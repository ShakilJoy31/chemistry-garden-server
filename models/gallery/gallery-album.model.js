const { DataTypes: dt } = require("sequelize");
const sequelize = require("../../database/connection");

const GalleryAlbum = sequelize.define(
  "gallery_album",
  {
    id: {
      type: dt.INTEGER,
      autoIncrement: true,
      unique: true,
      primaryKey: true,
    },
    title: {
      type: dt.STRING,
      allowNull: false,
      comment: "Album title e.g. 'Annual Reunion 2024'",
    },
    slug: {
      type: dt.STRING,
      allowNull: false,
      unique: true,
      comment: "URL-friendly title",
    },
    eventName: {
      type: dt.STRING,
      allowNull: false,
      comment: "Event name e.g. 'Golden Jubilee Reunion'",
    },
    eventDate: {
      type: dt.DATEONLY,
      allowNull: false,
      comment: "Date when the event took place",
    },
    year: {
      type: dt.INTEGER,
      allowNull: false,
      comment: "Year of the event for year-wise filtering",
    },
    caption: {
      type: dt.TEXT,
      allowNull: true,
      comment: "Short caption / summary of the album",
    },
    description: {
      type: dt.TEXT,
      allowNull: true,
      comment: "Long description of the album",
    },
    coverPhoto: {
      type: dt.STRING,
      allowNull: true,
      comment: "URL of the cover photo",
    },
    totalPhotos: {
      type: dt.INTEGER,
      defaultValue: 0,
      comment: "Cached count of photos in this album",
    },
    isPublished: {
      type: dt.BOOLEAN,
      defaultValue: true,
      comment: "Visibility flag for public users",
    },
    createdBy: {
      type: dt.INTEGER,
      allowNull: true,
      comment: "Admin ID who created the album",
    },
    updatedBy: {
      type: dt.INTEGER,
      allowNull: true,
      comment: "Admin ID who last updated the album",
    },
  },
  {
    tableName: "gallery_albums",
    timestamps: true,
    indexes: [
      { fields: ["year"] },
      { fields: ["eventName"] },
      { fields: ["isPublished"] },
    ],
  }
);

module.exports = GalleryAlbum;