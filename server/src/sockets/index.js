import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, TableSession, Branch } from '../models/index.js';
import { withoutTenantScope } from '../context/tenantContext.js';
import { getCachedRestaurantStatus } from '../services/tenantStatusCache.service.js';

let ioInstance = null;
let socketAttachedServer = null;

export const initSocket = (httpServer) => {
  if (ioInstance && socketAttachedServer === httpServer) {
    return ioInstance;
  }
  socketAttachedServer = httpServer;

  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        const cleanOrigin = String(origin || '').trim().replace(/\/+$/, '');
        const allowedExact = new Set([
          String(env.CLIENT_URL || '').trim().replace(/\/+$/, ''),
          'http://localhost:5173',
          'http://127.0.0.1:5173',
        ].filter(Boolean));
        if (
          !cleanOrigin ||
          allowedExact.has(cleanOrigin) ||
          /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(cleanOrigin)
        ) {
          callback(null, true);
        } else {
          callback(new Error('Socket CORS blocked'));
        }
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth || {};
      const headerAuth = socket.handshake.headers?.authorization;
      const bearerToken =
        headerAuth && headerAuth.startsWith('Bearer ') ? headerAuth.split(' ')[1] : null;

      const staffToken = auth.token || bearerToken;
      const sessionToken = auth.sessionToken || socket.handshake.headers?.['x-session-token'];

      if (staffToken) {
        const decoded = jwt.verify(staffToken, env.JWT_SECRET);

        if (decoded.type === 'CUSTOMER_SESSION') {
          const session = await withoutTenantScope(async () =>
            TableSession.findById(decoded.sessionId)
          );
          if (!session || session.status !== 'OPEN') {
            return next(new Error('Unauthorized: Session closed or invalid'));
          }
          if (session.restaurantId) {
            const st = await getCachedRestaurantStatus(session.restaurantId);
            if (st && ['SUSPENDED', 'CANCELLED'].includes(st.effectiveStatus)) {
              return next(new Error('TENANT_SUSPENDED: Restaurant subscription is paused'));
            }
          }
          socket.data.actorType = 'CUSTOMER';
          socket.data.restaurantId = session.restaurantId ? session.restaurantId.toString() : null;
          socket.data.sessionId = session._id.toString();
          socket.data.guestId = decoded.guestId;
          return next();
        }

        const user = await withoutTenantScope(async () => User.findById(decoded.sub));
        if (!user || !user.isActive) {
          return next(new Error('Unauthorized: Staff account inactive or missing'));
        }
        if (user.role !== 'superadmin' && user.restaurantId) {
          const st = await getCachedRestaurantStatus(user.restaurantId);
          if (st && ['SUSPENDED', 'CANCELLED'].includes(st.effectiveStatus)) {
            return next(new Error('TENANT_SUSPENDED: Restaurant subscription is paused'));
          }
        }
        socket.data.actorType = 'STAFF';
        socket.data.userId = user._id.toString();
        socket.data.role = user.role;
        socket.data.restaurantId = user.restaurantId ? user.restaurantId.toString() : null;
        socket.data.branchId = user.branchId ? user.branchId.toString() : null;
        return next();
      }

      if (sessionToken) {
        const decoded = jwt.verify(sessionToken, env.JWT_SECRET);
        if (decoded.type !== 'CUSTOMER_SESSION' || !decoded.sessionId) {
          return next(new Error('Unauthorized: Invalid sessionToken'));
        }
        const session = await withoutTenantScope(async () =>
          TableSession.findById(decoded.sessionId)
        );
        if (!session || session.status !== 'OPEN') {
          return next(new Error('Unauthorized: Session closed or invalid'));
        }
        if (session.restaurantId) {
          const st = await getCachedRestaurantStatus(session.restaurantId);
          if (st && ['SUSPENDED', 'CANCELLED'].includes(st.effectiveStatus)) {
            return next(new Error('TENANT_SUSPENDED: Restaurant subscription is paused'));
          }
        }
        socket.data.actorType = 'CUSTOMER';
        socket.data.restaurantId = session.restaurantId ? session.restaurantId.toString() : null;
        socket.data.sessionId = session._id.toString();
        socket.data.guestId = decoded.guestId;
        return next();
      }

      return next(new Error('Unauthorized: Missing auth token or sessionToken'));
    } catch (err) {
      return next(new Error(`Unauthorized: ${err.message}`));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { actorType, restaurantId, branchId, sessionId, role } = socket.data;

    if (actorType === 'STAFF') {
      if (role === 'superadmin') {
        socket.join('super');
      }
      if (restaurantId) {
        socket.join(`restaurant:${restaurantId}`);
      }
      if (branchId) {
        socket.join(`branch:${branchId}`);
      }
    } else if (actorType === 'CUSTOMER' && sessionId) {
      socket.join(`session:${sessionId}`);
    }

    socket.on('join:restaurant', (requestedRestaurantId, ack) => {
      if (
        actorType === 'STAFF' &&
        requestedRestaurantId &&
        (role === 'superadmin' || String(requestedRestaurantId) === String(restaurantId))
      ) {
        socket.join(`restaurant:${requestedRestaurantId}`);
        ack?.({ ok: true });
      } else {
        ack?.({ ok: false, error: 'Forbidden: Cross-tenant restaurant room denied' });
      }
    });

    socket.on('join:branch', async (requestedBranchId, ack) => {
      if (actorType !== 'STAFF' || !requestedBranchId) {
        return ack?.({ ok: false, error: 'Forbidden' });
      }
      if (role === 'superadmin') {
        socket.join(`branch:${requestedBranchId}`);
        return ack?.({ ok: true });
      }
      const branch = await withoutTenantScope(async () =>
        Branch.findById(requestedBranchId).select('restaurantId').lean()
      );
      if (
        branch &&
        String(branch.restaurantId) === String(restaurantId) &&
        (!branchId || String(branchId) === String(requestedBranchId))
      ) {
        socket.join(`branch:${requestedBranchId}`);
        return ack?.({ ok: true });
      }
      return ack?.({ ok: false, error: 'Forbidden: Cross-tenant branch room denied' });
    });

    socket.on('join:session', async (requestedSessionId, ack) => {
      if (!requestedSessionId) return ack?.({ ok: false, error: 'Invalid session' });

      if (actorType === 'CUSTOMER') {
        if (String(requestedSessionId) === String(sessionId)) {
          socket.join(`session:${requestedSessionId}`);
          return ack?.({ ok: true });
        }
        return ack?.({ ok: false, error: 'Forbidden: Cross-session room denied' });
      }

      if (actorType === 'STAFF') {
        if (role === 'superadmin') {
          socket.join(`session:${requestedSessionId}`);
          return ack?.({ ok: true });
        }
        const sess = await withoutTenantScope(async () =>
          TableSession.findById(requestedSessionId).select('restaurantId').lean()
        );
        if (sess && String(sess.restaurantId) === String(restaurantId)) {
          socket.join(`session:${requestedSessionId}`);
          return ack?.({ ok: true });
        }
      }
      return ack?.({ ok: false, error: 'Forbidden: Cross-tenant session room denied' });
    });

    socket.on('disconnect', () => {});
  });

  return ioInstance;
};

export const getIO = () => ioInstance;

export const emitToBranch = (branchId, event, payload) => {
  if (!ioInstance || !branchId) return;
  ioInstance.to(`branch:${String(branchId)}`).emit(event, payload);
};

export const emitToSession = (sessionId, event, payload) => {
  if (!ioInstance || !sessionId) return;
  ioInstance.to(`session:${String(sessionId)}`).emit(event, payload);
};

export const emitToRestaurant = (restaurantId, event, payload) => {
  if (!ioInstance || !restaurantId) return;
  ioInstance.to(`restaurant:${String(restaurantId)}`).emit(event, payload);
};

export const emitToSuper = (event, payload) => {
  if (!ioInstance) return;
  ioInstance.to('super').emit(event, payload);
};

// Emit tenant:suspended and disconnect active sockets belonging to a suspended restaurant
export const disconnectRestaurantSockets = async (restaurantId, payload = {}) => {
  if (!ioInstance || !restaurantId) return;
  const targetRestId = String(restaurantId);

  ioInstance.to(`restaurant:${targetRestId}`).emit('tenant:suspended', payload);

  const sessions = await withoutTenantScope(async () =>
    TableSession.find({ restaurantId: targetRestId, status: 'OPEN' }).select('_id').lean()
  );
  for (const s of sessions) {
    ioInstance.to(`session:${String(s._id)}`).emit('tenant:suspended', payload);
  }

  const allSockets = await ioInstance.fetchSockets();
  for (const sock of allSockets) {
    if (String(sock.data?.restaurantId || '') === targetRestId) {
      sock.disconnect(true);
    }
  }
};
