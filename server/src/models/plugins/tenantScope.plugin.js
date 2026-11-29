import mongoose from "mongoose";
import {
  getCurrentRestaurantId,
  isTenantBypassed,
  toObjectIdIfValid,
} from "../../context/tenantContext.js";

export function tenantScopePlugin(schema) {
  if (!schema.path("restaurantId")) {
    schema.add({
      restaurantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Restaurant",
        required: true,
        index: true,
      },
    });
  } else {
    schema.path("restaurantId").index(true);
  }

  schema.pre("validate", function (next) {
    if (!this.restaurantId) {
      const ctxRestaurantId = getCurrentRestaurantId();
      if (ctxRestaurantId) {
        this.restaurantId = toObjectIdIfValid(ctxRestaurantId);
      }
    }
    next();
  });

  const queryHooks = [
    "find",
    "findOne",
    "findOneAndUpdate",
    "findOneAndDelete",
    "findOneAndReplace",
    "updateOne",
    "updateMany",
    "deleteOne",
    "deleteMany",
    "countDocuments",
    "distinct",
  ];

  for (const hook of queryHooks) {
    schema.pre(hook, function (next) {
      const opts =
        typeof this.getOptions === "function" ? this.getOptions() : {};
      if (isTenantBypassed() || opts?.bypassTenantScope) {
        return next();
      }

      const ctxRestaurantId = getCurrentRestaurantId();
      if (!ctxRestaurantId) {
        return next(
          new Error(
            `[TenantIsolationError] Blocked un-scoped '${hook}' query on model '${this.model.modelName}'. No active tenant context.`,
          ),
        );
      }

      this.where({ restaurantId: toObjectIdIfValid(ctxRestaurantId) });
      next();
    });
  }

  schema.pre("insertMany", function (next, docs) {
    if (isTenantBypassed()) return next();

    const ctxRestaurantId = getCurrentRestaurantId();
    if (Array.isArray(docs)) {
      for (const doc of docs) {
        if (!doc.restaurantId) {
          if (!ctxRestaurantId) {
            return next(
              new Error(
                `[TenantIsolationError] Blocked un-scoped 'insertMany' on '${this.modelName}'.`,
              ),
            );
          }
          doc.restaurantId = toObjectIdIfValid(ctxRestaurantId);
        }
      }
    }
    next();
  });

  schema.pre("aggregate", function (next) {
    if (isTenantBypassed() || this.options?.bypassTenantScope) {
      return next();
    }

    const ctxRestaurantId = getCurrentRestaurantId();
    if (!ctxRestaurantId) {
      return next(
        new Error(
          `[TenantIsolationError] Blocked un-scoped 'aggregate' pipeline on '${this._model?.modelName || "Model"}'.`,
        ),
      );
    }

    this.pipeline().unshift({
      $match: { restaurantId: toObjectIdIfValid(ctxRestaurantId) },
    });
    next();
  });
}
