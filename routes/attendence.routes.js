const express = require("express");
const router = express.Router();
const verifyJWT = require("../middleware/verifyJWT");
const { selfCheckIn, selfCheckOut, getMyTodayAttendance, getDailyAttendanceReport, getAttendanceByDateRange, markAttendance, updateAttendance, getAttendanceRangeSummary, sendAbsenteeNotifications } = require("../controller/attendence/attendance.controller");
const { createIpConfig, getAllIpConfigs, getActiveIpConfigs, getIpConfigStats, updateIpConfig, toggleIpConfigStatus, deleteIpConfig } = require("../controller/attendence/wifiIpConfig.controller");


/* ============================================================
   ⚠️ STATIC ROUTES FIRST — to avoid /:id wildcard conflicts
============================================================ */


// 👇 ADD THIS CRON ROUTE
router.get("/cron/absentee", sendAbsenteeNotifications);

// Self attendance
router.post("/self/check-in", verifyJWT, selfCheckIn);
router.post("/self/check-out", verifyJWT, selfCheckOut);
router.get("/self/today", verifyJWT, getMyTodayAttendance);

// Admin reports
router.get("/reports/daily", verifyJWT, getDailyAttendanceReport);
router.get("/reports/range", verifyJWT, getAttendanceByDateRange);
router.get("/reports/range-summary", verifyJWT, getAttendanceRangeSummary);

// WiFi IP configs
router.post("/wifi-ip/create", verifyJWT, createIpConfig);
router.get("/wifi-ip/all", verifyJWT, getAllIpConfigs);
router.get("/wifi-ip/active", verifyJWT, getActiveIpConfigs);
router.get("/wifi-ip/stats", verifyJWT, getIpConfigStats);
router.put("/wifi-ip/update/:id", verifyJWT, updateIpConfig);
router.patch("/wifi-ip/toggle-status/:id", verifyJWT, toggleIpConfigStatus);
router.delete("/wifi-ip/delete/:id", verifyJWT, deleteIpConfig);

// Admin attendance
router.post("/mark", verifyJWT, markAttendance);
router.put("/update/:id", verifyJWT, updateAttendance);

module.exports = router;