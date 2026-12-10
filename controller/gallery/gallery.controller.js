const { Op } = require("sequelize");
const sequelize = require("../../database/connection");
const GalleryAlbum = require("../../models/gallery/gallery-album.model");
const GalleryPhoto = require("../../models/gallery/gallery-photo.model");

// ---------- Helper: create slug ----------
const createSlug = (text) =>
  text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

// ---------- Helper: ensure unique slug ----------
const ensureUniqueSlug = async (baseSlug, excludeId = null) => {
  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const where = { slug };
    if (excludeId) where.id = { [Op.ne]: excludeId };

    const existing = await GalleryAlbum.findOne({ where });
    if (!existing) return slug;

    slug = `${baseSlug}-${counter}`;
    counter++;
  }
};

// ---------- Helper: attach photos to album manually ----------
const attachPhotosToAlbum = async (album) => {
  if (!album) return null;
  const photos = await GalleryPhoto.findAll({
    where: { albumId: album.id },
    order: [["order", "ASC"], ["createdAt", "ASC"]],
  });
  return {
    ...album.toJSON(),
    photos,
  };
};

// =====================================================
// PUBLIC ROUTES
// =====================================================

//! Get all published albums (Public) — supports year & event filters
const getAllAlbums = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      year = "",
      eventName = "",
      sortBy = "eventDate",
      order = "DESC",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = { isPublished: true };

    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { eventName: { [Op.like]: `%${search}%` } },
        { caption: { [Op.like]: `%${search}%` } },
      ];
    }

    if (year) whereClause.year = year;
    if (eventName) whereClause.eventName = eventName;

    const { count, rows: albums } = await GalleryAlbum.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset,
      order: [[sortBy, order]],
    });

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Albums retrieved successfully",
      data: albums,
      pagination: {
        totalItems: count,
        totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting albums:", error);
    next(error);
  }
};

//! Get single album with all photos (Public)
const getAlbumById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({
      where: { id, isPublished: true },
    });

    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const albumWithPhotos = await attachPhotosToAlbum(album);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Album retrieved successfully",
      data: albumWithPhotos,
    });
  } catch (error) {
    console.error("Error getting album:", error);
    next(error);
  }
};

//! Get album by slug (Public)
const getAlbumBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const album = await GalleryAlbum.findOne({
      where: { slug, isPublished: true },
    });

    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const albumWithPhotos = await attachPhotosToAlbum(album);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Album retrieved successfully",
      data: albumWithPhotos,
    });
  } catch (error) {
    console.error("Error getting album by slug:", error);
    next(error);
  }
};

//! Get distinct years & events for filter dropdowns (Public)
const getGalleryFilters = async (req, res, next) => {
  try {
    const years = await GalleryAlbum.findAll({
      attributes: [[sequelize.fn("DISTINCT", sequelize.col("year")), "year"]],
      where: { isPublished: true },
      order: [["year", "DESC"]],
      raw: true,
    });

    const events = await GalleryAlbum.findAll({
      attributes: [
        [sequelize.fn("DISTINCT", sequelize.col("eventName")), "eventName"],
      ],
      where: { isPublished: true },
      order: [["eventName", "ASC"]],
      raw: true,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Filters retrieved successfully",
      data: {
        years: years.map((y) => y.year).filter(Boolean),
        events: events.map((e) => e.eventName).filter(Boolean),
      },
    });
  } catch (error) {
    console.error("Error getting gallery filters:", error);
    next(error);
  }
};

// =====================================================
// ADMIN ROUTES
// =====================================================

//! Create new album (Admin) — coverPhoto URL comes from request body
const createAlbum = async (req, res, next) => {
  try {
    const {
      title,
      eventName,
      eventDate,
      caption,
      description,
      coverPhoto,
      isPublished = true,
    } = req.body;

    if (!title || !eventName || !eventDate) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "Title, event name and event date are required!",
      });
    }

    // Derive year from eventDate
    const year = new Date(eventDate).getFullYear();

    // Generate unique slug
    const baseSlug = createSlug(title);
    const slug = await ensureUniqueSlug(baseSlug);

    const album = await GalleryAlbum.create({
      title,
      slug,
      eventName,
      eventDate,
      year,
      caption: caption || null,
      description: description || null,
      coverPhoto: coverPhoto || null,
      isPublished: isPublished === "true" || isPublished === true,
      createdBy: req.user?.id || null,
      updatedBy: req.user?.id || null,
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: "Album created successfully!",
      data: album,
    });
  } catch (error) {
    console.error("Error creating album:", error);
    next(error);
  }
};

//! Get all albums (Admin) — includes unpublished
const getAllAlbumsAdmin = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      year = "",
      isPublished = "",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { eventName: { [Op.like]: `%${search}%` } },
      ];
    }

    if (year) whereClause.year = year;
    if (isPublished !== "") {
      whereClause.isPublished = isPublished === "true";
    }

    const { count, rows: albums } = await GalleryAlbum.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset,
      order: [["createdAt", "DESC"]],
    });

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Albums retrieved successfully",
      data: albums,
      pagination: {
        totalItems: count,
        totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting admin albums:", error);
    next(error);
  }
};

//! Get single album (Admin) — includes unpublished
const getAlbumByIdAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({ where: { id } });

    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const albumWithPhotos = await attachPhotosToAlbum(album);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Album retrieved successfully",
      data: albumWithPhotos,
    });
  } catch (error) {
    console.error("Error getting album:", error);
    next(error);
  }
};

//! Update album (Admin)
const updateAlbum = async (req, res, next) => {
  try {
    const { id } = req.params;
    const album = await GalleryAlbum.findOne({ where: { id } });

    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const updateData = { ...req.body, updatedBy: req.user?.id || null };

    // Regenerate slug if title changed
    if (req.body.title && req.body.title !== album.title) {
      const baseSlug = createSlug(req.body.title);
      updateData.slug = await ensureUniqueSlug(baseSlug, album.id);
    }

    // Recompute year if eventDate changed
    if (req.body.eventDate) {
      updateData.year = new Date(req.body.eventDate).getFullYear();
    }

    // Normalize isPublished
    if (req.body.isPublished !== undefined) {
      updateData.isPublished =
        req.body.isPublished === "true" || req.body.isPublished === true;
    }

    await album.update(updateData);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Album updated successfully!",
      data: album,
    });
  } catch (error) {
    console.error("Error updating album:", error);
    next(error);
  }
};

//! Delete album (Admin) — manually deletes child photos
const deleteAlbum = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({ where: { id } });

    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    // Manually delete all photos in this album first
    await GalleryPhoto.destroy({ where: { albumId: album.id } });

    // Then delete album
    await album.destroy();

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Album and its photos deleted successfully!",
    });
  } catch (error) {
    console.error("Error deleting album:", error);
    next(error);
  }
};

//! Add photos to an album (Admin)
//! Body: { photos: [{ photoUrl, caption? }, ...] }
const addPhotosToAlbum = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({ where: { id } });
    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const { photos } = req.body;

    if (!photos || !Array.isArray(photos) || photos.length === 0) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "At least one photo is required!",
      });
    }

    // Validate each photo
    const invalid = photos.find(
      (p) => !p.photoUrl || typeof p.photoUrl !== "string"
    );
    if (invalid) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "Each photo must have a valid photoUrl!",
      });
    }

    // Get current max order
    const lastPhoto = await GalleryPhoto.findOne({
      where: { albumId: album.id },
      order: [["order", "DESC"]],
    });
    let nextOrder = lastPhoto ? lastPhoto.order + 1 : 0;

    const photoRecords = photos.map((p) => ({
      albumId: album.id,
      photoUrl: p.photoUrl,
      caption: p.caption || null,
      order: nextOrder++,
      uploadedBy: req.user?.id || null,
    }));

    const createdPhotos = await GalleryPhoto.bulkCreate(photoRecords);

    // Recompute cached count + set cover photo if album has none
    const totalPhotos = await GalleryPhoto.count({
      where: { albumId: album.id },
    });

    const updateData = { totalPhotos };
    if (!album.coverPhoto && createdPhotos.length > 0) {
      updateData.coverPhoto = createdPhotos[0].photoUrl;
    }

    await album.update(updateData);

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: `${createdPhotos.length} photo(s) added successfully!`,
      data: createdPhotos,
    });
  } catch (error) {
    console.error("Error adding photos:", error);
    next(error);
  }
};

//! Get all photos of an album (Admin)
const getAlbumPhotos = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({ where: { id } });
    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    const photos = await GalleryPhoto.findAll({
      where: { albumId: album.id },
      order: [["order", "ASC"], ["createdAt", "ASC"]],
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Photos retrieved successfully",
      data: photos,
    });
  } catch (error) {
    console.error("Error getting album photos:", error);
    next(error);
  }
};

//! Update single photo (caption / order) (Admin)
const updatePhoto = async (req, res, next) => {
  try {
    const { photoId } = req.params;

    const photo = await GalleryPhoto.findOne({ where: { id: photoId } });
    if (!photo) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Photo not found!",
      });
    }

    const updateData = {};
    if (req.body.caption !== undefined) updateData.caption = req.body.caption;
    if (req.body.order !== undefined) updateData.order = req.body.order;

    await photo.update(updateData);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Photo updated successfully!",
      data: photo,
    });
  } catch (error) {
    console.error("Error updating photo:", error);
    next(error);
  }
};

//! Delete single photo (Admin)
const deletePhoto = async (req, res, next) => {
  try {
    const { photoId } = req.params;

    const photo = await GalleryPhoto.findOne({ where: { id: photoId } });
    if (!photo) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Photo not found!",
      });
    }

    const albumId = photo.albumId;

    await photo.destroy();

    // Recompute album cached count
    const totalPhotos = await GalleryPhoto.count({ where: { albumId } });
    const album = await GalleryAlbum.findOne({ where: { id: albumId } });
    if (album) {
      await album.update({ totalPhotos });
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Photo deleted successfully!",
    });
  } catch (error) {
    console.error("Error deleting photo:", error);
    next(error);
  }
};

//! Toggle publish status (Admin)
const togglePublishAlbum = async (req, res, next) => {
  try {
    const { id } = req.params;

    const album = await GalleryAlbum.findOne({ where: { id } });
    if (!album) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Album not found!",
      });
    }

    await album.update({
      isPublished: !album.isPublished,
      updatedBy: req.user?.id || null,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `Album ${
        album.isPublished ? "published" : "unpublished"
      } successfully!`,
      data: album,
    });
  } catch (error) {
    console.error("Error toggling publish:", error);
    next(error);
  }
};

//! Gallery statistics (Admin)
const getGalleryStats = async (req, res, next) => {
  try {
    const totalAlbums = await GalleryAlbum.count();
    const publishedAlbums = await GalleryAlbum.count({
      where: { isPublished: true },
    });
    const totalPhotos = await GalleryPhoto.count();

    const albumsByYear = await GalleryAlbum.findAll({
      attributes: [
        "year",
        [sequelize.fn("COUNT", sequelize.col("id")), "count"],
      ],
      group: ["year"],
      order: [["year", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Gallery statistics retrieved successfully!",
      data: {
        totalAlbums,
        publishedAlbums,
        unpublishedAlbums: totalAlbums - publishedAlbums,
        totalPhotos,
        albumsByYear,
      },
    });
  } catch (error) {
    console.error("Error getting gallery stats:", error);
    next(error);
  }
};

module.exports = {
  // Public
  getAllAlbums,
  getAlbumById,
  getAlbumBySlug,
  getGalleryFilters,
  // Admin
  createAlbum,
  getAllAlbumsAdmin,
  getAlbumByIdAdmin,
  updateAlbum,
  deleteAlbum,
  addPhotosToAlbum,
  getAlbumPhotos,
  updatePhoto,
  deletePhoto,
  togglePublishAlbum,
  getGalleryStats,
};