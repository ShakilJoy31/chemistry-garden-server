const { Op } = require("sequelize");
const sequelize = require("../../database/connection");
const News = require("../../models/gallery/news.model");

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

    const existing = await News.findOne({ where });
    if (!existing) return slug;

    slug = `${baseSlug}-${counter}`;
    counter++;
  }
};

// =====================================================
// PUBLIC ROUTES
// =====================================================

//! Get all published news (Public)
const getAllNews = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      category = "",
      featured = "",
      sortBy = "publishedAt",
      order = "DESC",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = { isPublished: true };

    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { shortDescription: { [Op.like]: `%${search}%` } },
      ];
    }

    if (category) whereClause.category = category;
    if (featured !== "") whereClause.isFeatured = featured === "true";

    const { count, rows: newsList } = await News.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset,
      order: [
        ["isFeatured", "DESC"],
        [sortBy, order],
      ],
      attributes: { exclude: [] }, // keep all fields
    });

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News retrieved successfully",
      data: newsList,
      pagination: {
        totalItems: count,
        totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting news:", error);
    next(error);
  }
};

//! Get single published news by id (Public)
const getNewsById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({
      where: { id, isPublished: true },
    });

    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    // Increment view count (fire and forget)
    news.increment("viewCount").catch(() => {});

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News retrieved successfully",
      data: news,
    });
  } catch (error) {
    console.error("Error getting news:", error);
    next(error);
  }
};

//! Get single published news by slug (Public)
const getNewsBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const news = await News.findOne({
      where: { slug, isPublished: true },
    });

    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    news.increment("viewCount").catch(() => {});

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News retrieved successfully",
      data: news,
    });
  } catch (error) {
    console.error("Error getting news by slug:", error);
    next(error);
  }
};

//! Get latest featured / pinned news (Public)
const getFeaturedNews = async (req, res, next) => {
  try {
    const { limit = 5 } = req.query;

    const news = await News.findAll({
      where: { isPublished: true, isFeatured: true },
      limit: parseInt(limit, 10),
      order: [["publishedAt", "DESC"]],
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Featured news retrieved successfully",
      data: news,
    });
  } catch (error) {
    console.error("Error getting featured news:", error);
    next(error);
  }
};

//! Get distinct categories (Public)
const getNewsCategories = async (req, res, next) => {
  try {
    const rows = await News.findAll({
      attributes: [
        [sequelize.fn("DISTINCT", sequelize.col("category")), "category"],
      ],
      where: { isPublished: true },
      raw: true,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "Categories retrieved successfully",
      data: rows.map((r) => r.category).filter(Boolean),
    });
  } catch (error) {
    console.error("Error getting news categories:", error);
    next(error);
  }
};

// =====================================================
// ADMIN ROUTES
// =====================================================

//! Create news (Admin)
const createNews = async (req, res, next) => {
  try {
    const {
      title,
      category = "News",
      shortDescription,
      content,
      coverImage,
      documentUrl,
      documentName,
      isFeatured = false,
      isPublished = false,
    } = req.body;

    if (!title || !content) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        message: "Title and content are required!",
      });
    }

    const baseSlug = createSlug(title);
    const slug = await ensureUniqueSlug(baseSlug);

    const news = await News.create({
      title,
      slug,
      category,
      shortDescription: shortDescription || null,
      content,
      coverImage: coverImage || null,
      documentUrl: documentUrl || null,
      documentName: documentName || null,
      isFeatured: isFeatured === "true" || isFeatured === true,
      isPublished: isPublished === "true" || isPublished === true,
      publishedAt:
        isPublished === "true" || isPublished === true ? new Date() : null,
      createdBy: req.user?.id || null,
      updatedBy: req.user?.id || null,
    });

    return res.status(201).json({
      success: true,
      statusCode: 201,
      message: "News created successfully!",
      data: news,
    });
  } catch (error) {
    console.error("Error creating news:", error);
    next(error);
  }
};

//! Get all news (Admin) — includes unpublished
const getAllNewsAdmin = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      category = "",
      isPublished = "",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = {};

    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { shortDescription: { [Op.like]: `%${search}%` } },
      ];
    }

    if (category) whereClause.category = category;
    if (isPublished !== "") {
      whereClause.isPublished = isPublished === "true";
    }

    const { count, rows: newsList } = await News.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset,
      order: [["createdAt", "DESC"]],
    });

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News retrieved successfully",
      data: newsList,
      pagination: {
        totalItems: count,
        totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting admin news:", error);
    next(error);
  }
};

//! Get single news (Admin) — includes unpublished
const getNewsByIdAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({ where: { id } });

    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News retrieved successfully",
      data: news,
    });
  } catch (error) {
    console.error("Error getting news:", error);
    next(error);
  }
};

//! Update news (Admin)
const updateNews = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({ where: { id } });
    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    const updateData = { ...req.body, updatedBy: req.user?.id || null };

    // Regenerate slug if title changed
    if (req.body.title && req.body.title !== news.title) {
      const baseSlug = createSlug(req.body.title);
      updateData.slug = await ensureUniqueSlug(baseSlug, news.id);
    }

    // Normalize booleans
    if (req.body.isFeatured !== undefined) {
      updateData.isFeatured =
        req.body.isFeatured === "true" || req.body.isFeatured === true;
    }
    if (req.body.isPublished !== undefined) {
      const nextPublished =
        req.body.isPublished === "true" || req.body.isPublished === true;
      updateData.isPublished = nextPublished;

      // Set publishedAt on first publish
      if (nextPublished && !news.isPublished) {
        updateData.publishedAt = new Date();
      }
      // Reset publishedAt if unpublished
      if (!nextPublished && news.isPublished) {
        updateData.publishedAt = null;
      }
    }

    await news.update(updateData);

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News updated successfully!",
      data: news,
    });
  } catch (error) {
    console.error("Error updating news:", error);
    next(error);
  }
};

//! Delete news (Admin)
const deleteNews = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({ where: { id } });
    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    await news.destroy();

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News deleted successfully!",
    });
  } catch (error) {
    console.error("Error deleting news:", error);
    next(error);
  }
};

//! Toggle publish status (Admin)
const togglePublishNews = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({ where: { id } });
    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    const nextPublished = !news.isPublished;

    await news.update({
      isPublished: nextPublished,
      publishedAt: nextPublished ? new Date() : null,
      updatedBy: req.user?.id || null,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `News ${nextPublished ? "published" : "unpublished"} successfully!`,
      data: news,
    });
  } catch (error) {
    console.error("Error toggling publish:", error);
    next(error);
  }
};

//! Toggle featured status (Admin)
const toggleFeaturedNews = async (req, res, next) => {
  try {
    const { id } = req.params;

    const news = await News.findOne({ where: { id } });
    if (!news) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: "News not found!",
      });
    }

    await news.update({
      isFeatured: !news.isFeatured,
      updatedBy: req.user?.id || null,
    });

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: `News ${
        news.isFeatured ? "marked as featured" : "removed from featured"
      } successfully!`,
      data: news,
    });
  } catch (error) {
    console.error("Error toggling featured:", error);
    next(error);
  }
};

//! News statistics (Admin)
const getNewsStats = async (req, res, next) => {
  try {
    const total = await News.count();
    const published = await News.count({ where: { isPublished: true } });
    const drafts = await News.count({ where: { isPublished: false } });
    const featured = await News.count({ where: { isFeatured: true } });

    const byCategory = await News.findAll({
      attributes: [
        "category",
        [sequelize.fn("COUNT", sequelize.col("id")), "count"],
      ],
      group: ["category"],
    });

    const totalViews = await News.sum("viewCount");

    return res.status(200).json({
      success: true,
      statusCode: 200,
      message: "News statistics retrieved successfully!",
      data: {
        total,
        published,
        drafts,
        featured,
        totalViews: totalViews || 0,
        byCategory,
      },
    });
  } catch (error) {
    console.error("Error getting news stats:", error);
    next(error);
  }
};

module.exports = {
  // Public
  getAllNews,
  getNewsById,
  getNewsBySlug,
  getFeaturedNews,
  getNewsCategories,
  // Admin
  createNews,
  getAllNewsAdmin,
  getNewsByIdAdmin,
  updateNews,
  deleteNews,
  togglePublishNews,
  toggleFeaturedNews,
  getNewsStats,
};