import { AsyncLocalStorage } from "node:async_hooks";
import mongoose from "mongoose";

const tenantStorage = new AsyncLocalStorage();


export const getTenantStore = () => {
  return tenantStorage.getStore() || null;
};

export const getCurrentRestaurantId = () => {
  const store = getTenantStore();
  return store?.restaurantId ? String(store.restaurantId) : null;
};

export const isTenantBypassed = () => {
  const store = getTenantStore();
  return Boolean(store?.bypassTenantScope);
};

// A database query only starts when awaited, so start it here while the tenant is still set
const runIn = (store, fn) => tenantStorage.run(store, () => {
  const result = fn();
  return typeof result?.exec === 'function' ? result.exec() : result;
});

export const runWithTenant = (restaurantId, fn, extra = {}) => {
  const normalizedId = restaurantId ? String(restaurantId) : null;
  const store = {
    restaurantId: normalizedId,
    bypassTenantScope: false,
    ...extra,
  };
  return runIn(store, fn);
};

export const withoutTenantScope = (fn) => {
  const bypassStore = {
    restaurantId: null,
    bypassTenantScope: true,
  };
  return runIn(bypassStore, fn);
};

export const setActiveTenantOnRequest = (restaurantId) => {
  const nextStore = {
    restaurantId: restaurantId ? String(restaurantId) : null,
    bypassTenantScope: false,
  };
  const store = tenantStorage.getStore();
  if (store) {
    store.restaurantId = nextStore.restaurantId;
    store.bypassTenantScope = false;
  } else {
    tenantStorage.enterWith(nextStore);
  }
};

export const toObjectIdIfValid = (id) => {
  if (!id) return id;
  if (id instanceof mongoose.Types.ObjectId) return id;
  return mongoose.Types.ObjectId.isValid(String(id))
    ? new mongoose.Types.ObjectId(String(id))
    : id;
};
