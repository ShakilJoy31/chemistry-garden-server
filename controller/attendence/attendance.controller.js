const { Op } = require("sequelize");
const WifiIpConfig = require("../../models/attendence/wifiIpConfig.model");
const Attendance = require("../../models/attendence/attendance.model");
const { sendSingleSms } = require("../../utils/helper/smsService");
const BrotherEnterprise = require("../../models/Authentication/brotherEnterprise.model");

/* ============================================================
   HELPERS
============================================================ */
const getLocalDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const getLocalTime = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
};

const calculateOvertime = (checkIn, checkOut) => {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(`1970-01-01T${checkIn}`);
  const end = new Date(`1970-01-01T${checkOut}`);
  const hours = (end - start) / (1000 * 60 * 60);
  return hours > 8 ? hours - 8 : 0;
};

const transformConfig = (c) => (c.toJSON ? c.toJSON() : c);

/* ============================================================
   IP CONFIG CRUD
============================================================ */
const createIpConfig = async (req, res, next) => {
  try {
    const { ipAddress, name, isActive } = req.body;
    if (!ipAddress || !name)
      return res.status(400).json({ success: false, message: "IP address and name are required!" });

    const existing = await WifiIpConfig.findOne({ where: { ipAddress } });
    if (existing)
      return res.status(409).json({ success: false, message: "This IP address is already configured!" });

    const config = await WifiIpConfig.create({
      ipAddress,
      name,
      isActive: isActive !== undefined ? isActive : true,
      createdBy: req.user?.id,
      updatedBy: req.user?.id,
    });

    return res.status(201).json({
      success: true,
      message: "WiFi IP configuration created successfully!",
      data: transformConfig(config),
    });
  } catch (err) { next(err); }
};

const getAllIpConfigs = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = "", isActive } = req.query;
    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = {};
    if (search) {
      whereClause[Op.or] = [
        { ipAddress: { [Op.like]: `%${search}%` } },
        { name: { [Op.like]: `%${search}%` } },
      ];
    }
    if (isActive !== undefined && isActive !== "") {
      whereClause.isActive = isActive === "true";
    }

    const { count, rows } = await WifiIpConfig.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset,
      order: [["createdAt", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      message: "IP configurations retrieved successfully!",
      data: rows.map(transformConfig),
      pagination: {
        totalItems: count,
        totalPages: Math.ceil(count / limitNumber),
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (err) { next(err); }
};

const getActiveIpConfigs = async (req, res, next) => {
  try {
    const configs = await WifiIpConfig.findAll({
      where: { isActive: true },
      order: [["ownerName", "ASC"]],
      attributes: ["id", "ipAddress", "ownerName"],
    });
    return res.status(200).json({ success: true, data: configs });
  } catch (err) { next(err); }
};

const updateIpConfig = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { ipAddress, name, isActive } = req.body;
    const config = await WifiIpConfig.findByPk(id);
    if (!config) return res.status(404).json({ success: false, message: "IP config not found!" });

    if (ipAddress && ipAddress !== config.ipAddress) {
      const exists = await WifiIpConfig.findOne({ where: { ipAddress } });
      if (exists) return res.status(409).json({ success: false, message: "IP already exists!" });
    }

    await config.update({
      ipAddress: ipAddress || config.ipAddress,
      name: name || config.name,
      isActive: isActive !== undefined ? isActive : config.isActive,
      updatedBy: req.user?.id,
    });

    return res.status(200).json({
      success: true,
      message: "IP configuration updated!",
      data: transformConfig(config),
    });
  } catch (err) { next(err); }
};

const deleteIpConfig = async (req, res, next) => {
  try {
    const config = await WifiIpConfig.findByPk(req.params.id);
    if (!config) return res.status(404).json({ success: false, message: "IP config not found!" });
    await config.destroy();
    return res.status(200).json({ success: true, message: "IP configuration deleted!" });
  } catch (err) { next(err); }
};

const toggleIpConfigStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;
    if (isActive === undefined)
      return res.status(400).json({ success: false, message: "isActive is required!" });

    const config = await WifiIpConfig.findByPk(id);
    if (!config) return res.status(404).json({ success: false, message: "IP config not found!" });

    await config.update({ isActive, updatedBy: req.user?.id });
    return res.status(200).json({
      success: true,
      message: `IP ${isActive ? "activated" : "deactivated"} successfully!`,
      data: transformConfig(config),
    });
  } catch (err) { next(err); }
};

const getIpConfigStats = async (req, res, next) => {
  try {
    const total = await WifiIpConfig.count();
    const active = await WifiIpConfig.count({ where: { isActive: true } });
    const inactive = await WifiIpConfig.count({ where: { isActive: false } });
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const recentlyAdded = await WifiIpConfig.count({
      where: { createdAt: { [Op.gte]: thirtyDaysAgo } },
    });

    return res.status(200).json({
      success: true,
      data: { total, active, inactive, recentlyAdded },
    });
  } catch (err) { next(err); }
};

/* ============================================================
   ATTENDANCE — EMPLOYEE SELF
============================================================ */
const selfCheckIn = async (req, res, next) => {
  try {
    const { note, location, deviceInfo, ipAddress } = req.body;
    const employeeId = req.user?.id;
    const today = getLocalDate();
    const currentTime = getLocalTime();

    const employee = await BrotherEnterprise.findByPk(employeeId);
    if (!employee) return res.status(404).json({ success: false, message: "User not found!" });

    // OPTIONAL: Validate IP against whitelist
    if (ipAddress) {
      const validIp = await WifiIpConfig.findOne({
        where: { ipAddress, isActive: true },
      });
      // Uncomment to enforce IP validation
      // if (!validIp) {
      //   return res.status(403).json({
      //     success: false,
      //     message: "Your network is not authorized to check in!",
      //   });
      // }
    }

    let attendance = await Attendance.findOne({ where: { employeeId, date: today } });

    if (attendance?.checkIn) {
      return res.status(400).json({
        success: false,
        message: "You have already checked in today!",
        data: attendance,
      });
    }

    if (attendance) {
      await attendance.update({
        checkIn: currentTime,
        checkInNote: note || null,
        location: location || null,
        ipAddress: ipAddress || null,
        deviceInfo: deviceInfo || null,
        status: "present",
        markedBy: employeeId,
        markedByRole: "employee",
      });
    } else {
      attendance = await Attendance.create({
        employeeId,
        date: today,
        status: "present",
        checkIn: currentTime,
        checkInNote: note || null,
        location: location || null,
        ipAddress: ipAddress || null,
        deviceInfo: deviceInfo || null,
        markedBy: employeeId,
        markedByRole: "employee",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Check-in successful!",
      data: {
        ...attendance.toJSON(),
        employee: {
          id: employee.id,
          name: employee.name,
          employeeId: employee.id,
          designation: employee.role,
          department: employee.role,
        },
      },
    });
  } catch (err) { next(err); }
};

const selfCheckOut = async (req, res, next) => {
  try {
    const { note, location, deviceInfo, ipAddress } = req.body;
    const employeeId = req.user?.id;
    const today = getLocalDate();
    const currentTime = getLocalTime();

    const employee = await BrotherEnterprise.findByPk(employeeId);
    if (!employee) return res.status(404).json({ success: false, message: "User not found!" });

    const attendance = await Attendance.findOne({ where: { employeeId, date: today } });
    if (!attendance) return res.status(404).json({ success: false, message: "No check-in found for today!" });
    if (!attendance.checkIn) return res.status(400).json({ success: false, message: "Please check in first!" });
    if (attendance.checkOut) return res.status(400).json({ success: false, message: "Already checked out!" });

    const overtime = calculateOvertime(attendance.checkIn, currentTime);

    await attendance.update({
      checkOut: currentTime,
      checkOutNote: note || null,
      location: location || null,
      ipAddress: ipAddress || null,
      deviceInfo: deviceInfo || null,
      overtime,
      markedBy: employeeId,
      markedByRole: "employee",
    });

    return res.status(200).json({
      success: true,
      message: "Check-out successful!",
      data: {
        ...attendance.toJSON(),
        employee: {
          id: employee.id,
          name: employee.name,
          employeeId: employee.id,
          designation: employee.role,
          department: employee.role,
        },
      },
    });
  } catch (err) { next(err); }
};

const getMyTodayAttendance = async (req, res, next) => {
  try {
    const employeeId = req.user?.id;
    const today = getLocalDate();

    const attendance = await Attendance.findOne({ where: { employeeId, date: today } });
    const employee = await BrotherEnterprise.findByPk(employeeId, {
      attributes: ["id", "ownerName", "role", "email", "phoneNo"],
    });

    return res.status(200).json({
      success: true,
      data: {
        attendance: attendance || null,
        employee: employee
          ? {
              id: employee.id,
              name: employee.name,
              employeeId: employee.id,
              designation: employee.role,
              department: employee.role,
            }
          : null,
        hasCheckedIn: !!attendance?.checkIn,
        hasCheckedOut: !!attendance?.checkOut,
      },
    });
  } catch (err) { next(err); }
};

/* ============================================================
   ATTENDANCE — ADMIN
============================================================ */
const markAttendance = async (req, res, next) => {
  try {
    const { date, attendance: list } = req.body;
    const userId = req.user?.id;
    const role = req.user?.role || "admin";

    if (!date) return res.status(400).json({ success: false, message: "Date is required!" });
    if (!Array.isArray(list) || !list.length)
      return res.status(400).json({ success: false, message: "Attendance list required!" });

    const results = { successful: [], failed: [] };

    for (const item of list) {
      try {
        const { employeeId, status, checkIn, checkOut, note } = item;
        if (!employeeId || !status) {
          results.failed.push({ employeeId, reason: "Missing employeeId or status" });
          continue;
        }
        const emp = await BrotherEnterprise.findByPk(employeeId);
        if (!emp) {
          results.failed.push({ employeeId, reason: "User not found" });
          continue;
        }

        let overtime = 0;
        if (checkIn && checkOut && status === "present") overtime = calculateOvertime(checkIn, checkOut);

        await Attendance.upsert({
          employeeId,
          date,
          status,
          checkIn: checkIn || null,
          checkOut: checkOut || null,
          checkInNote: note || null,
          checkOutNote: note || null,
          overtime,
          markedBy: userId,
          markedByRole: role,
        });

        results.successful.push({ employeeId, name: emp.name, status });
      } catch (e) {
        results.failed.push({ employeeId: item.employeeId, reason: e.message });
      }
    }

    return res.status(200).json({
      success: true,
      message: `${results.successful.length} records processed, ${results.failed.length} failed`,
      data: results,
    });
  } catch (err) { next(err); }
};

const getDailyAttendanceReport = async (req, res, next) => {
  try {
    const { date } = req.query;
    const targetDate = date || getLocalDate();

    const allEmployees = await BrotherEnterprise.findAll({
      where: { status: "active" },
      attributes: ["id", "ownerName", "role", "email"],
    });

    const records = await Attendance.findAll({ where: { date: targetDate } });
    const map = new Map(records.map((r) => [r.employeeId, r]));

    const combined = allEmployees.map((emp) => ({
      ...(map.get(emp.id)?.toJSON() || {
        employeeId: emp.id,
        date: targetDate,
        status: "absent",
        checkIn: null,
        checkOut: null,
      }),
      employee: {
        id: emp.id,
        name: emp.name,
        employeeId: emp.id,
        designation: emp.role,
        department: emp.role,
      },
    }));

    const present = combined.filter((r) => r.status === "present").length;
    const absent = combined.filter((r) => r.status === "absent").length;
    const late = combined.filter((r) => r.status === "late").length;
    const halfDay = combined.filter((r) => r.status === "half-day").length;

    return res.status(200).json({
      success: true,
      data: {
        date: targetDate,
        totalEmployees: allEmployees.length,
        present,
        absent,
        late,
        halfDay,
        attendanceRate:
          allEmployees.length > 0
            ? ((present + late + halfDay) / allEmployees.length) * 100
            : 0,
        records: combined,
      },
    });
  } catch (err) { next(err); }
};

const getAttendanceByDateRange = async (req, res, next) => {
  try {
    const { startDate, endDate, employeeId, status, department, shift } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    if (!startDate || !endDate)
      return res.status(400).json({ success: false, message: "Start date and end date are required!" });

    const whereClause = { date: { [Op.between]: [startDate, endDate] } };
    if (employeeId) whereClause.employeeId = employeeId;
    if (status) whereClause.status = status;

    const { count, rows } = await Attendance.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [["date", "DESC"]],
    });

    const empIds = [...new Set(rows.map((r) => r.employeeId))];
    const employees = await BrotherEnterprise.findAll({
      where: { id: empIds },
      attributes: ["id", "ownerName", "role", "email"],
    });
    const empMap = new Map(employees.map((e) => [e.id, e]));

    const formatted = rows.map((r) => ({
      ...r.toJSON(),
      employee: empMap.get(r.employeeId) || null,
    }));

    return res.status(200).json({
      success: true,
      data: formatted,
      pagination: {
        totalItems: count,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        itemsPerPage: limit,
      },
    });
  } catch (err) { next(err); }
};

const updateAttendance = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, checkIn, checkOut, note } = req.body;
    const userId = req.user?.id;

    const attendance = await Attendance.findByPk(id);
    if (!attendance) return res.status(404).json({ success: false, message: "Record not found!" });

    let overtime = attendance.overtime;
    if (checkIn && checkOut && status === "present") overtime = calculateOvertime(checkIn, checkOut);

    await attendance.update({
      status: status || attendance.status,
      checkIn: checkIn || attendance.checkIn,
      checkOut: checkOut || attendance.checkOut,
      checkInNote: note || attendance.checkInNote,
      checkOutNote: note || attendance.checkOutNote,
      overtime,
      markedBy: userId,
      markedByRole: "admin",
    });

    return res.status(200).json({
      success: true,
      message: "Attendance updated!",
      data: attendance,
    });
  } catch (err) { next(err); }
};
/* ============================================================
   ATTENDANCE — RANGE SUMMARY (rich dashboard + per-day detail)
============================================================ */
const getAttendanceRangeSummary = async (req, res, next) => {
  try {
    const { startDate, endDate, employeeId, status, search = "" } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "Start date and end date are required!",
      });
    }

    /* ---------- All active employees ---------- */
    const allEmployees = await BrotherEnterprise.findAll({
      where: { status: "active" },
      attributes: ["id", "ownerName", "role", "email", "phoneNo"],
      order: [["ownerName", "ASC"]],
    });

    /* ---------- Filter employees ---------- */
    let filteredEmployees = allEmployees;
    if (employeeId) {
      filteredEmployees = allEmployees.filter(
        (e) => String(e.id) === String(employeeId)
      );
    }
    if (search) {
      const q = String(search).toLowerCase();
      filteredEmployees = filteredEmployees.filter(
        (e) =>
          (e.ownerName || "").toLowerCase().includes(q) || // 👈 FIX: was e.name
          (e.email || "").toLowerCase().includes(q) ||
          (e.phoneNo || "").toLowerCase().includes(q)
      );
    }

    /* ---------- Fetch attendance records ---------- */
    const whereClause = { date: { [Op.between]: [startDate, endDate] } };
    if (employeeId) whereClause.employeeId = employeeId;
    if (status) whereClause.status = status;

    const records = await Attendance.findAll({
      where: whereClause,
      order: [
        ["date", "ASC"],
        ["employeeId", "ASC"],
      ],
    });

    /* ---------- Index by employee + date ---------- */
    const byEmployee = new Map(); // empId -> Map(date -> record)
    for (const r of records) {
      if (!byEmployee.has(r.employeeId)) byEmployee.set(r.employeeId, new Map());
      byEmployee.get(r.employeeId).set(r.date, r);
    }

    /* ---------- Build date array ---------- */
    const start = new Date(startDate);
    const end = new Date(endDate);
    const dates = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      dates.push(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
          2,
          "0"
        )}-${String(d.getDate()).padStart(2, "0")}`
      );
    }

    /* ---------- Helper: compute hours for a record ---------- */
    const calcHours = (rec) => {
      if (!rec?.checkIn || !rec?.checkOut) return 0;
      const s = new Date(`1970-01-01T${rec.checkIn}`);
      const e = new Date(`1970-01-01T${rec.checkOut}`);
      return (e - s) / (1000 * 60 * 60);
    };

    /* ---------- Per-employee breakdown + per-day detail ---------- */
    const perEmployee = filteredEmployees.map((emp) => {
      const empMap = byEmployee.get(emp.id) || new Map();
      const statusCount = { present: 0, late: 0, "half-day": 0, absent: 0 };
      let totalOvertime = 0;
      let totalHours = 0;

      /* Day-by-day array */
      const days = dates.map((date) => {
        const rec = empMap.get(date);
        if (rec) {
          statusCount[rec.status] = (statusCount[rec.status] || 0) + 1;
          const overtime = Number(rec.overtime || 0);
          const hours = calcHours(rec);
          totalOvertime += overtime;
          totalHours += hours;
          return {
            date,
            status: rec.status,
            checkIn: rec.checkIn || null,
            checkOut: rec.checkOut || null,
            hours: Number(hours.toFixed(2)),
            overtime: Number(overtime.toFixed(2)),
            note: rec.checkInNote || rec.checkOutNote || null,
            recorded: true,
          };
        }
        // No record for this date → absent
        statusCount.absent += 1;
        return {
          date,
          status: "absent",
          checkIn: null,
          checkOut: null,
          hours: 0,
          overtime: 0,
          note: null,
          recorded: false,
        };
      });

      const totalDays = dates.length;
      const attendanceRate =
        totalDays > 0
          ? Math.round(
              ((statusCount.present +
                statusCount.late +
                statusCount["half-day"]) /
                totalDays) *
                100
            )
          : 0;

      return {
        employee: {
          id: emp.id,
          ownerName: emp.ownerName, // 👈 FIX: frontend reads this
          name: emp.ownerName,      // 👈 FIX: was emp.name (undefined)
          role: emp.role,
          email: emp.email,
          phoneNo: emp.phoneNo,
          employeeCode: `EMP-${emp.id}`,
        },
        totalDays,
        present: statusCount.present,
        late: statusCount.late,
        halfDay: statusCount["half-day"],
        absent: statusCount.absent,
        attendanceRate,
        totalOvertime: Number(totalOvertime.toFixed(2)),
        totalHours: Number(totalHours.toFixed(2)),
        days,
      };
    });

    /* ---------- Aggregates ---------- */
    const totalPresent = records.filter((r) => r.status === "present").length;
    const totalLate = records.filter((r) => r.status === "late").length;
    const totalHalfDay = records.filter((r) => r.status === "half-day").length;
    const totalAbsentMarked = records.filter((r) => r.status === "absent").length;
    const totalOvertime = records.reduce(
      (s, r) => s + Number(r.overtime || 0),
      0
    );

    /* ---------- Daily trend (aggregate) ---------- */
    const dailyTrend = dates.map((date) => {
      const dayRecords = records.filter((r) => r.date === date);
      return {
        date,
        present: dayRecords.filter((r) => r.status === "present").length,
        late: dayRecords.filter((r) => r.status === "late").length,
        halfDay: dayRecords.filter((r) => r.status === "half-day").length,
        absent: dayRecords.filter((r) => r.status === "absent").length,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Attendance range summary retrieved successfully.",
      data: {
        startDate,
        endDate,
        totalDays: dates.length,
        totalEmployees: filteredEmployees.length,
        totalRecords: records.length,
        dates,
        totals: {
          present: totalPresent,
          late: totalLate,
          halfDay: totalHalfDay,
          absent: totalAbsentMarked,
          overtime: Number(totalOvertime.toFixed(2)),
        },
        overallAttendanceRate:
          dates.length > 0 && filteredEmployees.length > 0
            ? Math.round(
                ((totalPresent + totalLate + totalHalfDay) /
                  (dates.length * filteredEmployees.length)) *
                  100
              )
            : 0,
        perEmployee,
        dailyTrend,
      },
    });
  } catch (err) {
    console.error("getAttendanceRangeSummary error:", err);
    next(err);
  }
};

/* ============================================================
   CRON: SEND ABSENTEE NOTIFICATIONS (8:00 PM)
============================================================ */
const sendAbsenteeNotifications = async (req, res, next) => {
  try {
    // 1. Security check for Cron Job
    const secret = req.headers["x-cron-secret"];
    if (!secret || secret !== process.env.CRON_SECRET) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    const today = getLocalDate(); // e.g., "2026-11-19"
    console.log(`\n⏰ Running Absentee Notification Cron for ${today}...`);

    // 2. Fetch all active users (all roles)
    const allUsers = await BrotherEnterprise.findAll({
      where: { status: "active" },
      attributes: ["id", "ownerName", "role", "phoneNo", "telegramChatId"],
    });

    if (allUsers.length === 0) {
      return res.json({ success: true, message: "No active users found." });
    }

    // 3. Fetch today's attendance records
    const todayRecords = await Attendance.findAll({
      where: { date: today },
    });

    // 4. Map records by employeeId for quick lookup
    const attendanceMap = new Map();
    todayRecords.forEach((rec) => {
      attendanceMap.set(rec.employeeId, rec);
    });

    // 5. Find absentees (Users with no record OR a record marked as 'absent')
    const absentees = allUsers.filter((user) => {
      const record = attendanceMap.get(user.id);
      // If no record exists, they are absent. If record exists, check status.
      return !record || record.status === "absent";
    });

    console.log(`Found ${absentees.length} absent user(s).`);

    let smsSent = 0;
    let tgSent = 0;
    let failed = 0;

    // 6. Send notifications to absentees
    for (const user of absentees) {
      const message = `Hi ${user.name}, our records show you are marked as ABSENT for today.`;

      // A. Send SMS
      if (user.phoneNo) {
        try {
          const smsResult = await sendSingleSms({
            phoneNo: user.phoneNo,
            message: message,
            scheduledAt: null,
            audienceId: null,
          });
          if (smsResult.status === "sent") smsSent++;
          else failed++;
        } catch (e) {
          console.error(`SMS failed for ${user.name}:`, e.message);
          failed++;
        }
      }


    }

    console.log(`✅ Cron Complete: SMS Sent: ${smsSent}, TG Sent: ${tgSent}, Failed: ${failed}`);

    return res.status(200).json({
      success: true,
      message: "Absentee notifications processed.",
      data: {
        date: today,
        totalActiveUsers: allUsers.length,
        totalAbsentees: absentees.length,
        smsSent,
        telegramSent: tgSent,
        failed,
      },
    });
  } catch (err) {
    console.error("sendAbsenteeNotifications error:", err);
    next(err);
  }
};



module.exports = {
  createIpConfig,
  getAllIpConfigs,
  getActiveIpConfigs,
  updateIpConfig,
  deleteIpConfig,
  toggleIpConfigStatus,
  getIpConfigStats,
  selfCheckIn,
  selfCheckOut,
  getMyTodayAttendance,
  markAttendance,
  getDailyAttendanceReport,
  getAttendanceByDateRange,
  getAttendanceRangeSummary,
  updateAttendance,
  sendAbsenteeNotifications
};