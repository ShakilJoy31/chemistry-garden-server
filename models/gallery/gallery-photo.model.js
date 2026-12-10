const { DataTypes: dt } = require("sequelize");
const sequelize = require("../../database/connection");

const GalleryPhoto = sequelize.define(
  "gallery_photo",
  {
    id: {
      type: dt.INTEGER,
      autoIncrement: true,
      unique: true,
      primaryKey: true,
    },
    albumId: {
      type: dt.INTEGER,
      allowNull: false,
      comment: "ID of the parent album (gallery_albums.id)",
    },
    photoUrl: {
      type: dt.STRING,
      allowNull: false,
      comment: "URL / path of the uploaded photo",
    },
    caption: {
      type: dt.STRING,
      allowNull: true,
      comment: "Optional caption for individual photo",
    },
    order: {
      type: dt.INTEGER,
      defaultValue: 0,
      comment: "Display order inside album",
    },
    uploadedBy: {
      type: dt.INTEGER,
      allowNull: true,
      comment: "Admin ID who uploaded the photo",
    },
  },
  {
    tableName: "gallery_photos",
    timestamps: true,
    indexes: [{ fields: ["albumId"] }],
  }
);

module.exports = GalleryPhoto;