export const hasFeature = (restaurant, featureKey) => {
  if (!restaurant || !featureKey) return false;
  const flags = restaurant.featureFlags || {};
  return Boolean(flags[featureKey]);
};
