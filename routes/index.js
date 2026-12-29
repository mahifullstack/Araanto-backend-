const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const categoryRoutes = require('./category.routes');
const productRoutes = require('./product.routes');
const catalogRoutes = require('./catalog.routes');
const enquiryRoutes = require('./enquiry.routes');
const customerRoutes = require('./customer.routes');
const myProfileRoutes = require('./myProfile.routes');
const saleRoutes = require('./sale.routes');
const salesActivityRoutes = require('./salesActivity.routes');
const salesReportRoutes = require('./salesReport.routes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/catalog', catalogRoutes);
router.use('/enquiries', enquiryRoutes);
router.use('/customers', customerRoutes);
router.use('/me/customer-profile', myProfileRoutes);
router.use('/sales', saleRoutes);
router.use('/sales-activities', salesActivityRoutes);
router.use('/sales-reports', salesReportRoutes);

module.exports = router;
