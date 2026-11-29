import { AsyncLocalStorage } from "node:async_hooks";
import mongoose from "mongoose";

const tenantStorage = new AsyncLocalStorage();

// Fallback store for async continuations when Express exits a synchronous als.run callback
let fallbackStore = null;

export const getTenantStore = () => {
  return tenantStorage.getStore() || fallbackStore || null;
};

export const getCurrentRestaurantId = () => {
  const store = getTenantStore();
  return store?.restaurantId ? String(store.restaurantId) : null;
};

export const isTenantBypassed = () => {
  const store = getTenantStore();
  return Boolean(store?.bypassTenantScope);
};

export const runWithTenant = (restaurantId, fn, extra = {}) => {
  const normalizedId = restaurantId ? String(restaurantId) : null;
  const store = {
    restaurantId: normalizedId,
    bypassTenantScope: false,
    ...extra,
  };
  fallbackStore = store;
  return tenantStorage.run(store, fn);
};

export const withoutTenantScope = (fn) => {
  const bypassStore = {
    restaurantId: null,
    bypassTenantScope: true,
  };
  return tenantStorage.run(bypassStore, fn);
};

export const setActiveTenantOnRequest = (restaurantId) => {
  const nextStore = {
    restaurantId: restaurantId ? String(restaurantId) : null,
    bypassTenantScope: false,
  };
  fallbackStore = nextStore;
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
