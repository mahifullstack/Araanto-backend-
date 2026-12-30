const { MasterValue } = require('../../models/MasterValue');

function tryRequireModel(modPath, exportName) {
  try {
    const mod = require(modPath);
    return exportName ? mod[exportName] : mod;
  } catch {
    return null;
  }
}

const ProductCategory = tryRequireModel('../../models/ProductCategory', 'ProductCategory') || tryRequireModel('../../models/ProductCategory');
const ServiceCategory = tryRequireModel('../../models/ServiceCategory', 'ServiceCategory') || tryRequireModel('../../models/ServiceCategory');
const RepairCategory = tryRequireModel('../../models/RepairCategory', 'RepairCategory') || tryRequireModel('../../models/RepairCategory');
const InventoryCategory = tryRequireModel('../../models/InventoryCategory', 'InventoryCategory') || tryRequireModel('../../models/InventoryCategory');
const AssetCategory = tryRequireModel('../../models/AssetCategory', 'AssetCategory') || tryRequireModel('../../models/AssetCategory');
const Department = tryRequireModel('../../models/Department', 'Department');
const Designation = tryRequireModel('../../models/Designation', 'Designation');

const REGISTRY = {
  // Existing models via adapter
  PRODUCT_CATEGORY: { source: 'MODEL', model: ProductCategory, hasParent: false, isPublic: true, allowCreate: true, allowDeactivate: true, mappable: true },
  SERVICE_CATEGORY: { source: 'MODEL', model: ServiceCategory, hasParent: false, isPublic: true, allowCreate: true, allowDeactivate: true, mappable: true },
  REPAIR_CATEGORY: { source: 'MODEL', model: RepairCategory, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: true },
  INVENTORY_CATEGORY: { source: 'MODEL', model: InventoryCategory, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  ASSET_CATEGORY: { source: 'MODEL', model: AssetCategory, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  DEPARTMENT: { source: 'MODEL', model: Department, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  DESIGNATION: { source: 'MODEL', model: Designation, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },

  // New MasterValue types
  TASK_TYPE: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  AREA: { source: 'MASTER_VALUE', model: MasterValue, hasParent: true, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  UNIT: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  REMINDER_TYPE: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  PAYMENT_MODE: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: false, allowCreate: false, allowDeactivate: true, mappable: false },
  CHALLAN_TYPE: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: false, allowCreate: true, allowDeactivate: true, mappable: false },
  TICKET_STATUS_LABEL: { source: 'MASTER_VALUE', model: MasterValue, hasParent: false, isPublic: true, allowCreate: false, allowDeactivate: false, mappable: false },
};

function getTypeMeta(type) {
  const key = String(type || '').toUpperCase();
  const meta = REGISTRY[key];
  if (!meta) return null;
  return { type: key, ...meta };
}

function listMasterTypes() {
  return Object.entries(REGISTRY).map(([type, meta]) => ({
    type,
    source: meta.source,
    available: Boolean(meta.model),
    hasParent: meta.hasParent,
    isPublic: meta.isPublic,
    allowCreate: meta.allowCreate,
    allowDeactivate: meta.allowDeactivate,
    mappable: meta.mappable,
  }));
}

module.exports = { REGISTRY, getTypeMeta, listMasterTypes };
