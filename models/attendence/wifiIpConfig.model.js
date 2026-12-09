const { DataTypes: dt } = require("sequelize");
const sequelize = require("../../database/connection");

const WifiIpConfig = sequelize.define(
  "wifi-ip-config",
  {
    id: { type: dt.INTEGER, autoIncrement: true, primaryKey: true },
    ipAddress: { type: dt.STRING, allowNull: false, unique: true },
    name: { type: dt.STRING, allowNull: false },
    isActive: { type: dt.BOOLEAN, defaultValue: true },
    createdBy: { type: dt.INTEGER, allowNull: true },
    updatedBy: { type: dt.INTEGER, allowNull: true },
  },
  { tableName: "wifi_ip_configs", timestamps: true }
);

module.exports = WifiIpConfig;