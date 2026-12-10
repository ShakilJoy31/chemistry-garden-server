const express = require("express");
const {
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
} = require("../controller/gallery/gallery.controller");
const verifyJWT = require("../middleware/verifyJWT");

const router = express.Router();

// =====================================================
// PUBLIC ROUTES (no auth required)
// =====================================================
router.get("/albums", getAllAlbums);
router.get("/albums/filters", getGalleryFilters);
router.get("/albums/slug/:slug", getAlbumBySlug);
router.get("/albums/:id", getAlbumById);

// =====================================================
// ADMIN ROUTES (JWT required)
// =====================================================
// Album management
router.get("/admin/albums", verifyJWT, getAllAlbumsAdmin);
router.get("/admin/albums/:id", verifyJWT, getAlbumByIdAdmin);
router.post("/admin/albums", verifyJWT, createAlbum);
router.put("/admin/albums/:id", verifyJWT, updateAlbum);
router.delete("/admin/albums/:id", verifyJWT, deleteAlbum);
router.patch("/admin/albums/:id/toggle-publish", verifyJWT, togglePublishAlbum);

// Photo management
router.get("/admin/albums/:id/photos", verifyJWT, getAlbumPhotos);
router.post("/admin/albums/:id/photos", verifyJWT, addPhotosToAlbum);
router.put("/admin/photos/:photoId", verifyJWT, updatePhoto);
router.delete("/admin/photos/:photoId", verifyJWT, deletePhoto);

// Stats
router.get("/admin/stats", verifyJWT, getGalleryStats);

module.exports = router;