// models/sms/sms.model.js
const { DataTypes: dt } = require("sequelize");
const sequelize = require("../../database/connection");

/* ============================================================
   SMS TEMPLATE MODEL (Pre-written messages)
============================================================ */
const SmsTemplate = sequelize.define("sms-templates", {
  id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
  title: { type: dt.STRING, allowNull: false },
  category: { type: dt.STRING, allowNull: false, defaultValue: "general" }, // e.g., 'otp', 'promo', 'general'
  body: { type: dt.TEXT, allowNull: false },
  createdBy: { type: dt.INTEGER, allowNull: true },
}, { tableName: "sms-templates", timestamps: true });

/* ============================================================
   SMS AUDIENCE MODEL (Groups of phone numbers)
============================================================ */
const SmsAudience = sequelize.define("sms-audiences", {
  id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
  name: { type: dt.STRING, allowNull: false },
  description: { type: dt.TEXT, allowNull: true },
}, { tableName: "sms-audiences", timestamps: true });

/* ============================================================
   SMS AUDIENCE CONTACT MODEL (Numbers inside an audience)
============================================================ */
const SmsAudienceContact = sequelize.define("sms-audience-contacts", {
  id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
  audienceId: { type: dt.INTEGER, allowNull: false },
  phoneNo: { type: dt.STRING, allowNull: false },
  name: { type: dt.STRING, allowNull: true },
}, { tableName: "sms-audience-contacts", timestamps: true });

/* ============================================================
   SMS HISTORY MODEL (Logs)
============================================================ */
const SmsHistory = sequelize.define("sms-history", {
  id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
  phoneNo: { type: dt.STRING, allowNull: false },
  message: { type: dt.TEXT, allowNull: false },
  status: { type: dt.STRING, allowNull: false, defaultValue: "pending" }, // pending, sent, failed
  apiResponse: { type: dt.TEXT, allowNull: true },
  scheduledAt: { type: dt.DATE, allowNull: true },
  sentAt: { type: dt.DATE, allowNull: true },
  audienceId: { type: dt.INTEGER, allowNull: true },
}, { tableName: "sms-history", timestamps: true });

/* ============================================================
   SMS CATEGORY MODEL (Dynamic Categories)
============================================================ */
const SmsCategory = sequelize.define("sms-categories", {
  id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
  name: { type: dt.STRING, allowNull: false, unique: true },
  description: { type: dt.STRING, allowNull: true },
}, { tableName: "sms-categories", timestamps: true });



module.exports = { SmsTemplate, SmsAudience, SmsAudienceContact, SmsHistory, SmsCategory };