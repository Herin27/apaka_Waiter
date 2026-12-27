import { Ingredient, MenuItem, Order } from '../models/index.js';
import { emitToBranch } from '../sockets/index.js';

// direction -1 takes stock for items not yet deducted; +1 gives it back.
const moveStock = async (orderId, items, direction, by) => {
  try {
    const order = await Order.findById(orderId).select('orderNo branchId');
    for (const item of items) {
      const want = direction === -1 ? { $ne: true } : true;
      // Claim the item first so the same dish is never counted twice
      const claim = await Order.updateOne(
        { _id: orderId, items: { $elemMatch: { _id: item._id, stockDeducted: want } } },
        { $set: { 'items.$.stockDeducted': direction === -1 } }
      );
      if (!claim.modifiedCount) continue;
      const dish = await MenuItem.findById(item.menuItemId).lean();
      for (const r of dish?.recipe || []) {
        const ing = await Ingredient.findById(r.ingredientId);
        if (!ing) continue;
        const delta = direction * r.qtyPerServing * item.qty;
        ing.currentStock = Math.max(0, Number((ing.currentStock + delta).toFixed(3)));
        ing.movements.push({
          type: direction === -1 ? 'ORDER_DEDUCT' : 'ADJUSTMENT',
          delta,
          balanceAfter: ing.currentStock,
          reason: `Order ${order.orderNo}${direction === 1 ? ' cancelled' : ''}`,
          by,
        });
        await ing.save();
        if (ing.currentStock <= ing.lowStockThreshold) {
          emitToBranch(order.branchId, 'inventory:low', { ingredientId: ing._id, name: ing.name, currentStock: ing.currentStock });
        }
      }
    }
  } catch (err) {
    console.error('Inventory update error:', err.message);
  }
};

export const deductInventoryForOrder = (order, by = 'ORDER') =>
  moveStock(order._id, order.items.filter((i) => !['PLACED', 'CANCELLED', 'REJECTED'].includes(i.status)), -1, by);

export const restoreInventory = (orderId, items, by = 'CANCEL') => moveStock(orderId, items, 1, by);
