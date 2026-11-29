export const hasFeature = (restaurant, featureKey) => {
  if (!restaurant || !featureKey) return false;
  return Boolean(restaurant.featureFlags?.[featureKey]);
};
