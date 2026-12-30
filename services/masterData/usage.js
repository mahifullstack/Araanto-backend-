const { MasterValue } = require('../../models/MasterValue');
const { CategoryMapping } = require('../../models/CategoryMapping');

function tryModel(path, exportName) {
  try {
    const m = require(path);
    return exportName ? m[exportName] : m;
  } catch {
    return null;
  }
}

const Product = tryModel('../../models/Product');
const Complaint = tryModel('../../models/Complaint', 'Complaint');
const Repair = tryModel('../../models/Repair', 'Repair');
const Asset = tryModel('../../models/Asset', 'Asset');
const Employee = tryModel('../../models/Employee', 'Employee');

const USAGE_CHECKS = {
  PRODUCT_CATEGORY: Product ? [{ label: 'products', model: Product, field: 'categoryId' }] : [],
  SERVICE_CATEGORY: Complaint ? [{ label: 'complaints', model: Complaint, field: 'serviceCategoryId' }] : [],
  REPAIR_CATEGORY: Repair ? [{ label: 'repairs', model: Repair, field: 'categoryId' }] : [],
  ASSET_CATEGORY: Asset ? [{ label: 'assets', model: Asset, field: 'categoryId' }] : [],
  DEPARTMENT: Employee ? [{ label: 'employees', model: Employee, field: 'departmentId' }] : [],
  DESIGNATION: Employee ? [{ label: 'employees', model: Employee, field: 'designationId' }] : [],
};

async function getUsageCounts(type, id) {
  const key = String(type || '').toUpperCase();
  const checks = USAGE_CHECKS[key];
  const counts = {};
  let total = 0;

  if (checks) {
    for (const c of checks) {
      const count = await c.model.countDocuments({ [c.field]: id });
      if (count > 0) {
        counts[c.label] = count;
        total += count;
      }
    }
  }

  if (key === 'AREA') {
    const mappingCount = await CategoryMapping.countDocuments({ areaIds: id });
    if (mappingCount > 0) {
      counts.categoryMappings = mappingCount;
      total += mappingCount;
    }
  }

  const childrenCount = await MasterValue.countDocuments({ parentId: id });
  if (childrenCount > 0) {
    counts.children = childrenCount;
    total += childrenCount;
  }

  const activeChildrenCount = await MasterValue.countDocuments({ parentId: id, isActive: true });

  return {
    type: key,
    id: String(id),
    hasUsageRegistry: Boolean(checks) || key === 'AREA',
    total,
    counts,
    activeChildrenCount,
  };
}

module.exports = { getUsageCounts };
