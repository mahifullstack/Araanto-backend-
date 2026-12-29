const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const itemService = require('../services/item.service');

const listCategories = asyncHandler(async (_req, res) => {
  const categories = await itemService.listCategories();
  return sendSuccess(res, { message: 'Inventory categories fetched', data: { categories } });
});
const createCategory = asyncHandler(async (req, res) => {
  const category = await itemService.createCategory(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Inventory category created', data: { category } });
});
const updateCategory = asyncHandler(async (req, res) => {
  const category = await itemService.updateCategory(req.params.id, req.body);
  return sendSuccess(res, { message: 'Inventory category updated', data: { category } });
});

const listGodowns = asyncHandler(async (_req, res) => {
  const godowns = await itemService.listGodowns();
  return sendSuccess(res, { message: 'Godowns fetched', data: { godowns } });
});
const createGodown = asyncHandler(async (req, res) => {
  const godown = await itemService.createGodown(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Godown created', data: { godown } });
});
const updateGodown = asyncHandler(async (req, res) => {
  const godown = await itemService.updateGodown(req.params.id, req.body);
  return sendSuccess(res, { message: 'Godown updated', data: { godown } });
});

const listSuppliers = asyncHandler(async (_req, res) => {
  const suppliers = await itemService.listSuppliers();
  return sendSuccess(res, { message: 'Suppliers fetched', data: { suppliers } });
});
const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await itemService.createSupplier(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Supplier created', data: { supplier } });
});
const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await itemService.updateSupplier(req.params.id, req.body);
  return sendSuccess(res, { message: 'Supplier updated', data: { supplier } });
});

const listItems = asyncHandler(async (req, res) => {
  const result = await itemService.listItems({ query: req.query });
  return sendSuccess(res, { message: 'Items fetched', data: { items: result.items }, meta: result.meta });
});
const createItem = asyncHandler(async (req, res) => {
  const item = await itemService.createItem({ actor: req.user, payload: req.body });
  return sendSuccess(res, { statusCode: 201, message: 'Item created', data: { item } });
});
const updateItem = asyncHandler(async (req, res) => {
  const item = await itemService.updateItem({ actor: req.user, id: req.params.id, payload: req.body });
  return sendSuccess(res, { message: 'Item updated', data: { item } });
});

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listGodowns,
  createGodown,
  updateGodown,
  listSuppliers,
  createSupplier,
  updateSupplier,
  listItems,
  createItem,
  updateItem,
};
