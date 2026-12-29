const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const taskService = require('../services/task.service');

const listEngineerTasks = asyncHandler(async (req, res) => {
  const result = await taskService.listTasks({
    actor: req.user,
    query: req.query,
    isEngineer: true,
  });
  return sendSuccess(res, {
    message: 'Tasks fetched successfully',
    data: { tasks: result.tasks },
    meta: result.meta,
  });
});

const getEngineerTaskCounts = asyncHandler(async (req, res) => {
  const counts = await taskService.getTaskCounts({
    actor: req.user,
    query: req.query,
    isEngineer: true,
  });
  return sendSuccess(res, {
    message: 'Task counts fetched successfully',
    data: { counts },
  });
});

const getEngineerTaskHistory = asyncHandler(async (req, res) => {
  const result = await taskService.getTaskHistory({
    actor: req.user,
    query: req.query,
    isEngineer: true,
  });
  return sendSuccess(res, {
    message: 'Task history fetched successfully',
    data: { history: result.history },
    meta: result.meta,
  });
});

const getEngineerTaskDetail = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskDetail({
    actor: req.user,
    id: req.params.id,
    isEngineer: true,
  });
  return sendSuccess(res, {
    message: 'Task fetched successfully',
    data: { task },
  });
});

const listAdminTasks = asyncHandler(async (req, res) => {
  const result = await taskService.listTasks({
    actor: req.user,
    query: req.query,
    isEngineer: false,
  });
  return sendSuccess(res, {
    message: 'Tasks fetched successfully',
    data: { tasks: result.tasks },
    meta: result.meta,
  });
});

const getAdminTaskCounts = asyncHandler(async (req, res) => {
  const counts = await taskService.getTaskCounts({
    actor: req.user,
    query: req.query,
    isEngineer: false,
  });
  return sendSuccess(res, {
    message: 'Task counts fetched successfully',
    data: { counts },
  });
});

const getAdminTaskHistory = asyncHandler(async (req, res) => {
  const result = await taskService.getTaskHistory({
    actor: req.user,
    query: req.query,
    isEngineer: false,
  });
  return sendSuccess(res, {
    message: 'Task history fetched successfully',
    data: { history: result.history },
    meta: result.meta,
  });
});

const getAdminTaskDetail = asyncHandler(async (req, res) => {
  const task = await taskService.getTaskDetail({
    actor: req.user,
    id: req.params.id,
    isEngineer: false,
  });
  return sendSuccess(res, {
    message: 'Task fetched successfully',
    data: { task },
  });
});

const createWorkTask = asyncHandler(async (req, res) => {
  const task = await taskService.createWorkTask({
    actor: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'WORK task created successfully',
    data: { task },
  });
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask({
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Task updated successfully',
    data: { task },
  });
});

module.exports = {
  listEngineerTasks,
  getEngineerTaskCounts,
  getEngineerTaskHistory,
  getEngineerTaskDetail,
  listAdminTasks,
  getAdminTaskCounts,
  getAdminTaskHistory,
  getAdminTaskDetail,
  createWorkTask,
  updateTask,
};
