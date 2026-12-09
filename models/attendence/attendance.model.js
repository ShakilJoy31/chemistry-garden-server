const { DataTypes: dt } = require("sequelize");
const sequelize = require("../../database/connection");

const Attendance = sequelize.define(
  "attendance",
  {
    id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
    employeeId: { type: dt.INTEGER, allowNull: false },
    date: { type: dt.DATEONLY, allowNull: false },
    status: {
      type: dt.ENUM("present", "absent", "late", "half-day"),
      allowNull: false,
      defaultValue: "absent",
    },
    checkIn: { type: dt.TIME, allowNull: true },
    checkOut: { type: dt.TIME, allowNull: true },
    checkInNote: { type: dt.TEXT, allowNull: true },
    checkOutNote: { type: dt.TEXT, allowNull: true },
    markedBy: { type: dt.INTEGER, allowNull: false },
    markedByRole: {
      type: dt.ENUM("admin", "employee"),
      allowNull: false,
      defaultValue: "employee",
    },
    overtime: { type: dt.FLOAT, defaultValue: 0 },
    location: { type: dt.JSON, allowNull: true },
    ipAddress: { type: dt.STRING, allowNull: true },
    deviceInfo: { type: dt.TEXT, allowNull: true },
  },
  {
    tableName: "attendance",
    timestamps: true,
    indexes: [{ unique: true, fields: ["employeeId", "date"] }],
  }
);

module.exports = Attendance;