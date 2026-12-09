const express = require("express");
const router = express.Router();
const { createBrotherEnterprise, checkBrotherEnterpriseCredentials, getPendingBrotherEnterpriseForActivation, getAllBrotherEnterprises, getBrotherEnterpriseById, updateBrotherEnterprise, deleteBrotherEnterprise, updateBrotherEnterpriseStatus, changeBrotherEnterprisePassword, getBrotherEnterpriseStats, getUsersForAttendance, registerEnterprise, updateUser, deleteUser } = require("../controller/auth/brotherEnterprise.controller");
const verifyJWT = require("../middleware/verifyJWT");

//! Public routes (no authentication required)
router.post("/register-super-admin", createBrotherEnterprise);
router.post("/login-super-admin", checkBrotherEnterpriseCredentials);
router.get("/get-pending-enterprise-for-activation/:id", getPendingBrotherEnterpriseForActivation);

//! Protected routes (authentication required)
router.get("/get-enterprises", verifyJWT, getAllBrotherEnterprises);
router.get("/get-enterprise/:id", verifyJWT, getBrotherEnterpriseById);
router.put("/update-enterprise/:id", verifyJWT, updateBrotherEnterprise);
router.delete("/delete-enterprise/:id", verifyJWT, deleteBrotherEnterprise);
router.put("/update-super-admin-status/:id", updateBrotherEnterpriseStatus);
router.put("/change-enterprise-password/:id", verifyJWT, changeBrotherEnterprisePassword);
router.get("/get-enterprise-stats", verifyJWT, getBrotherEnterpriseStats);

//! New route for Attendance Users
router.get("/get-attendance-users", verifyJWT, getUsersForAttendance);
//! NEW: CRUD Routes for User Management (Super Admin, Manager, Employee)
router.post("/register-enterprise", verifyJWT, registerEnterprise);  // CREATE
router.put("/update-user/:id", verifyJWT, updateUser);               // UPDATE
router.delete("/delete-user/:id", verifyJWT, deleteUser);            // DELETE

module.exports = router;