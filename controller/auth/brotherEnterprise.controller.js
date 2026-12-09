const { Op } = require("sequelize");
const BrotherEnterprise = require("../../models/Authentication/brotherEnterprise.model");
const sequelize = require("../../database/connection");
const { generateAccessToken, generateRefreshToken } = require("../../middleware/jwtHelper");

//! Helper function to transform enterprise response
const transformEnterpriseResponse = (enterprise) => {
  const enterpriseData = enterprise.toJSON ? enterprise.toJSON() : enterprise;
  
  // Remove sensitive data
  delete enterpriseData.password;
  
  // Add document photos object
  enterpriseData.documents = {
    ownerNidFront: enterprise.ownerNidFrontSide || "",
    ownerNidBack: enterprise.ownerNidBackSide || "",
  };
  
  // Format timestamps
  if (enterpriseData.createdAt) {
    enterpriseData.joinedDate = new Date(enterpriseData.createdAt).toLocaleDateString('en-BD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  return enterpriseData;
};

//! Create new brother enterprise
const  createBrotherEnterprise = async (req, res, next) => {
  try {
    const {
      // Company Information
      companyName,
      tradeLicenseNo,
      binNo,
      tinNo,
      
      // Owner Information
      ownerName,
      ownerPhoto,
      ownerNidOrPassportNo,
      ownerNidFrontSide,
      ownerNidBackSide,
      
      // Contact Information
      phoneNo,
      email,
      website,
      
      // Address
      address,
      city,
      state,
      postalCode,
      country = "Bangladesh",
      
      // Business Details
      businessType,
      yearOfEstablishment,
      numberOfEmployees,
      
      // Bank Details
      bankName,
      bankAccountNo,
      bankBranch,
      
      // System Fields
      status = "pending",
      role = "brother-enterprise",
      notes,
      
      // Password (will be set to phoneNo if not provided)
      password,
    } = req.body;

    // Validate required fields
    if (!companyName || !ownerName || !phoneNo || !email || !address || !city || !state) {
      return res.status(400).json({
        success: false,
        message: "Company name, owner name, phone number, email, and address are required!",
      });
    }

    // Check if email already exists
    const emailExists = await BrotherEnterprise.findOne({ where: { email } });
    if (emailExists) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered!",
      });
    }

    // Check if phone already exists
    const phoneExists = await BrotherEnterprise.findOne({ where: { phoneNo } });
    if (phoneExists) {
      return res.status(409).json({
        success: false,
        message: "This phone number is already registered!",
      });
    }

    // Check if trade license exists (if provided)
    if (tradeLicenseNo) {
      const licenseExists = await BrotherEnterprise.findOne({ where: { tradeLicenseNo } });
      if (licenseExists) {
        return res.status(409).json({
          success: false,
          message: "This trade license number is already registered!",
        });
      }
    }

    // Create new enterprise
    const newEnterprise = await BrotherEnterprise.create({
      // Company Information
      companyName,
      tradeLicenseNo: tradeLicenseNo || null,
      binNo: binNo || null,
      tinNo: tinNo || null,
      
      // Owner Information
      ownerName,
      ownerPhoto: ownerPhoto || null,
      ownerNidOrPassportNo: ownerNidOrPassportNo || null,
      ownerNidFrontSide: ownerNidFrontSide || "",
      ownerNidBackSide: ownerNidBackSide || "",
      
      // Contact Information
      phoneNo,
      email,
      website: website || null,
      
      // Address
      address,
      city,
      state,
      postalCode: postalCode || null,
      country,
      
      // Business Details
      businessType: businessType || null,
      yearOfEstablishment: yearOfEstablishment ? parseInt(yearOfEstablishment) : null,
      numberOfEmployees: numberOfEmployees ? parseInt(numberOfEmployees) : null,
      
      // Bank Details
      bankName: bankName || null,
      bankAccountNo: bankAccountNo || null,
      bankBranch: bankBranch || null,
      
      // System Fields
      role,
      status,
      notes: notes || null,
      password: password || phoneNo, // Default password to phone number if not provided
    });

    // Transform response
    const enterpriseData = transformEnterpriseResponse(newEnterprise);

    // Generate tokens even for pending users (but they can't login until active)
    const userForToken = {
      id: newEnterprise.id,
      email: newEnterprise.email,
      role: newEnterprise.role,
      status: newEnterprise.status,
      companyName: newEnterprise.companyName
    };
    
    const accessToken = generateAccessToken(userForToken);
    const refreshToken = generateRefreshToken(userForToken);

    const responseData = {
      ...enterpriseData,
      tokens: {
        accessToken,
        refreshToken
      },
      accountInfo: {
        id: newEnterprise.id,
        companyName: newEnterprise.companyName,
        email: newEnterprise.email,
        status: newEnterprise.status,
        role: newEnterprise.role,
        message: newEnterprise.status === 'pending' 
          ? "Account created successfully but is pending for approval"
          : "Account created successfully"
      }
    };

    return res.status(201).json({
      success: true,
      message: newEnterprise.status === 'pending' 
        ? "Registration successful! Your account is pending approval." 
        : "Brother Enterprise created successfully!",
      data: responseData,
    });
  } catch (error) {
    console.error("Error creating brother enterprise:", error);
    next(error);
  }
};

//! Get all brother enterprises with pagination and filtering
const getAllBrotherEnterprises = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      status = "",
      city = "",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = {};

    // Add search functionality
    if (search) {
      whereClause[Op.or] = [
        { companyName: { [Op.like]: `%${search}%` } },
        { ownerName: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phoneNo: { [Op.like]: `%${search}%` } },
        { tradeLicenseNo: { [Op.like]: `%${search}%` } },
      ];
    }

    // Add status filter
    if (status) {
      whereClause.status = status;
    }

    // Add city filter
    if (city) {
      whereClause.city = { [Op.like]: `%${city}%` };
    }

    const { count, rows: enterprises } = await BrotherEnterprise.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset: offset,
      order: [["createdAt", "DESC"]],
      attributes: { exclude: ["password"] },
    });

    // Transform each enterprise
    const transformedEnterprises = enterprises.map(enterprise => 
      transformEnterpriseResponse(enterprise)
    );

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      message: "Brother enterprises retrieved successfully!",
      data: transformedEnterprises,
      pagination: {
        totalItems: count,
        totalPages: totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting brother enterprises:", error);
    next(error);
  }
};

//! Get brother enterprise by ID
const getBrotherEnterpriseById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const enterprise = await BrotherEnterprise.findOne({
      where: { id },
      attributes: { exclude: ["password"] },
    });

    if (!enterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found!",
      });
    }

    // Transform response
    const enterpriseData = transformEnterpriseResponse(enterprise);

    return res.status(200).json({
      success: true,
      message: "Brother Enterprise retrieved successfully!",
      data: enterpriseData,
    });
  } catch (error) {
    console.error("Error getting brother enterprise by ID:", error);
    next(error);
  }
};

//! Get pending brother enterprise for account activation
const getPendingBrotherEnterpriseForActivation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const enterprise = await BrotherEnterprise.findOne({
      where: { id },
      attributes: { exclude: ["password"] },
    });

    if (!enterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found!",
      });
    }

    // Transform response
    const enterpriseData = transformEnterpriseResponse(enterprise);

    return res.status(200).json({
      success: true,
      message: "Pending brother enterprise retrieved successfully!",
      data: enterpriseData,
    });
  } catch (error) {
    console.error("Error getting pending brother enterprise:", error);
    next(error);
  }
};

//! Update brother enterprise
const updateBrotherEnterprise = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // Check if enterprise exists
    const existingEnterprise = await BrotherEnterprise.findOne({ where: { id } });
    if (!existingEnterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found!",
      });
    }

    // Check if new email already exists (if changed)
    if (updateData.email && updateData.email !== existingEnterprise.email) {
      const emailExists = await BrotherEnterprise.findOne({ 
        where: { email: updateData.email } 
      });
      if (emailExists) {
        return res.status(409).json({
          success: false,
          message: "This email is already registered!",
        });
      }
    }

    // Check if new phone already exists (if changed)
    if (updateData.phoneNo && updateData.phoneNo !== existingEnterprise.phoneNo) {
      const phoneExists = await BrotherEnterprise.findOne({ 
        where: { phoneNo: updateData.phoneNo } 
      });
      if (phoneExists) {
        return res.status(409).json({
          success: false,
          message: "This phone number is already registered!",
        });
      }
    }

    // Check if new trade license already exists (if changed)
    if (updateData.tradeLicenseNo && updateData.tradeLicenseNo !== existingEnterprise.tradeLicenseNo) {
      const licenseExists = await BrotherEnterprise.findOne({ 
        where: { tradeLicenseNo: updateData.tradeLicenseNo } 
      });
      if (licenseExists) {
        return res.status(409).json({
          success: false,
          message: "This trade license number is already registered!",
        });
      }
    }

    // Parse numeric fields
    if (updateData.yearOfEstablishment) {
      updateData.yearOfEstablishment = parseInt(updateData.yearOfEstablishment);
    }
    if (updateData.numberOfEmployees) {
      updateData.numberOfEmployees = parseInt(updateData.numberOfEmployees);
    }

    // Perform update
    await BrotherEnterprise.update(updateData, {
      where: { id },
    });

    // Fetch updated enterprise
    const updatedEnterprise = await BrotherEnterprise.findOne({
      where: { id },
      attributes: { exclude: ["password"] },
    });

    // Transform response
    const enterpriseData = transformEnterpriseResponse(updatedEnterprise);

    return res.status(200).json({
      success: true,
      message: "Brother Enterprise updated successfully!",
      data: enterpriseData,
    });
  } catch (error) {
    console.error("Error updating brother enterprise:", error);
    next(error);
  }
};

//! Delete brother enterprise
const deleteBrotherEnterprise = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existingEnterprise = await BrotherEnterprise.findOne({ where: { id } });

    if (!existingEnterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found!",
      });
    }

    await BrotherEnterprise.destroy({ where: { id } });

    return res.status(200).json({
      success: true,
      message: "Brother Enterprise deleted successfully!",
    });
  } catch (error) {
    console.error("Error deleting brother enterprise:", error);
    next(error);
  }
};

//! Update brother enterprise status (approve/reject)
const updateBrotherEnterpriseStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const enterprise = await BrotherEnterprise.findOne({ where: { id } });
    if (!enterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found!",
      });
    }

    await BrotherEnterprise.update({ status }, { where: { id } });

    // Fetch updated enterprise
    const updatedEnterprise = await BrotherEnterprise.findOne({
      where: { id },
      attributes: { exclude: ["password"] },
    });

    // Transform response
    const enterpriseData = transformEnterpriseResponse(updatedEnterprise);

    return res.status(200).json({
      success: true,
      message: `Brother Enterprise ${status} successfully!`,
      data: enterpriseData,
    });
  } catch (error) {
    console.error("Error updating brother enterprise status:", error);
    next(error);
  }
};

//! Check brother enterprise credentials (login with phone number)
const checkBrotherEnterpriseCredentials = async (req, res, next) => {
  try {
    const { phoneNo, password } = req.body;

    // Check if phone and password are provided
    if (!phoneNo || !password) {
      return res.status(400).json({
        success: false,
        message: "Both phone number and password are required.",
      });
    }

    // Find the enterprise by phone number
    let enterprise = await BrotherEnterprise.findOne({
      where: { phoneNo },
    });

    // If not found
    if (!enterprise) {
      return res.status(404).json({
        success: false,
        message: "Invalid phone number or password.",
      });
    }

    // Check if the password matches
    if (enterprise.password !== password) {
      return res.status(401).json({
        success: false,
        message: "Invalid phone number or password.",
      });
    }

    // Check status - Only allow login if status is 'active'
    if (enterprise.status.toLowerCase() !== "active") {
      let statusMessage = "";

      if (enterprise.status.toLowerCase() === "pending") {
        statusMessage =
          "Your account is pending approval. You will be able to login once your account is approved.";
      } else if (enterprise.status.toLowerCase() === "inactive") {
        statusMessage =
          "Your account is currently inactive. Please contact support to reactivate your account.";
      } else {
        statusMessage = `Your account status is "${enterprise.status}". Please contact support for assistance.`;
      }

      return res.status(403).json({
        success: false,
        message: statusMessage,
        accountInfo: {
          id: enterprise.id,
          companyName: enterprise.companyName,
          phoneNo: enterprise.phoneNo,
          email: enterprise.email,
          status: enterprise.status,
          role: enterprise.role,
        },
      });
    }

    // Update last login time
    await BrotherEnterprise.update(
      { lastLoginAt: new Date() },
      { where: { id: enterprise.id } }
    );

    // Remove password from response
    const enterpriseResponse = transformEnterpriseResponse(enterprise);

    // Generate tokens
    const userForToken = {
      id: enterprise.id,
      phoneNo: enterprise.phoneNo,
      email: enterprise.email,
      role: enterprise.role,
      status: enterprise.status,
      companyName: enterprise.companyName
    };
    
    const accessToken = generateAccessToken(userForToken);
    const refreshToken = generateRefreshToken(userForToken);

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      data: {
        ...enterpriseResponse,
        tokens: {
          accessToken,
          refreshToken
        }
      },
    });
  } catch (error) {
    console.error("Error checking brother enterprise credentials:", error);
    next(error);
  }
};

//! Change password for brother enterprise
const changeBrotherEnterprisePassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    // Validate input
    if (!currentPassword || !newPassword || !confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "All password fields are required",
      });
    }

    // Check if new password and confirm password match
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({
        success: false,
        message: "New password and confirmation password do not match",
      });
    }

    // Check if new password is different from current password
    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password",
      });
    }

    // Validate password strength
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters long",
      });
    }

    // Find the enterprise
    const enterprise = await BrotherEnterprise.findOne({
      where: { id },
      attributes: ['id', 'email', 'password', 'companyName', 'role']
    });

    if (!enterprise) {
      return res.status(404).json({
        success: false,
        message: "Brother Enterprise not found",
      });
    }

    // Verify current password
    if (enterprise.password !== currentPassword) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    // Update the password
    await BrotherEnterprise.update(
      { password: newPassword },
      { where: { id } }
    );

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
      data: {
        id: enterprise.id,
        email: enterprise.email,
        companyName: enterprise.companyName,
        role: enterprise.role
      }
    });

  } catch (error) {
    console.error("Error changing password:", error);
    next(error);
  }
};

//! Get brother enterprise statistics
const getBrotherEnterpriseStats = async (req, res, next) => {
  try {
    const totalEnterprises = await BrotherEnterprise.count();
    const activeEnterprises = await BrotherEnterprise.count({
      where: { status: "active" },
    });
    const pendingEnterprises = await BrotherEnterprise.count({
      where: { status: "pending" },
    });
    const inactiveEnterprises = await BrotherEnterprise.count({
      where: { status: "inactive" },
    });

    // Count by city
    const byCity = await BrotherEnterprise.findAll({
      attributes: [
        "city",
        [sequelize.fn("COUNT", sequelize.col("city")), "count"],
      ],
      group: ["city"],
    });

    return res.status(200).json({
      success: true,
      message: "Brother Enterprise statistics retrieved successfully!",
      data: {
        total: totalEnterprises,
        active: activeEnterprises,
        pending: pendingEnterprises,
        inactive: inactiveEnterprises,
        byCity,
      },
    });
  } catch (error) {
    console.error("Error getting brother enterprise stats:", error);
    next(error);
  }
};


const getUsersForAttendance = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 100,
      search = "",
      status = "active",
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = {};

    // Only fetch active users by default
    if (status) {
      whereClause.status = status;
    }

    // Search by name, email, or phone
    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phoneNo: { [Op.like]: `%${search}%` } },
      ];
    }

    const { count, rows: users } = await BrotherEnterprise.findAndCountAll({
      where: whereClause,
      limit: limitNumber,
      offset: offset,
      order: [["ownerName", "ASC"]],
      attributes: { exclude: ["password"] },
    });

    const totalPages = Math.ceil(count / limitNumber);

    return res.status(200).json({
      success: true,
      message: "Attendance users retrieved successfully!",
      data: users,
      pagination: {
        totalItems: count,
        totalPages: totalPages,
        currentPage: pageNumber,
        itemsPerPage: limitNumber,
      },
    });
  } catch (error) {
    console.error("Error getting attendance users:", error);
    next(error);
  }
};

/**
 * ! CREATE: Add a new user (Super Admin, Manager, or Employee)
 * Matches the frontend payload: role, ownerName, companyName, etc.
 */
const registerEnterprise = async (req, res, next) => {
  try {
    const {
      companyName,
      ownerName, // The frontend sends 'ownerName' for the user's name
      phoneNo,
      email,
      address,
      city,
      state,
      password,
      role = "employee", // Default to employee if not sent
      status = "active",
    } = req.body;

    // Validate required fields
    if (!ownerName || !phoneNo || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, phone number, email, and password are required!",
      });
    }

    // Check for unique email and phone
    const existingUser = await BrotherEnterprise.findOne({
      where: { [Op.or]: [{ email }, { phoneNo }] },
    });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email or phone number is already registered!",
      });
    }

    // Create the user
    const newUser = await BrotherEnterprise.create({
      companyName: companyName || "N/A",
      ownerName,
      phoneNo,
      email,
      address: address || "N/A",
      city: city || "N/A",
      state: state || "N/A",
      password,
      role,
      status,
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully!",
      data: transformEnterpriseResponse(newUser),
    });
  } catch (error) {
    console.error("Error registering user:", error);
    next(error);
  }
};

/**
 * ! UPDATE: Edit an existing user
 */
const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const user = await BrotherEnterprise.findByPk(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found!" });
    }

    // Check for unique email/phone conflicts (excluding self)
    if (updateData.email || updateData.phoneNo) {
      const orClause = [];
      if (updateData.email) orClause.push({ email: updateData.email });
      if (updateData.phoneNo) orClause.push({ phoneNo: updateData.phoneNo });

      const conflict = await BrotherEnterprise.findOne({
        where: { [Op.or]: orClause, id: { [Op.ne]: id } },
      });
      if (conflict) {
        return res.status(409).json({ success: false, message: "Email or phone number is already in use!" });
      }
    }

    // Update fields
    await user.update({
      companyName: updateData.companyName !== undefined ? updateData.companyName : user.companyName,
      ownerName: updateData.ownerName !== undefined ? updateData.ownerName : user.ownerName,
      email: updateData.email !== undefined ? updateData.email : user.email,
      phoneNo: updateData.phoneNo !== undefined ? updateData.phoneNo : user.phoneNo,
      role: updateData.role !== undefined ? updateData.role : user.role,
      status: updateData.status !== undefined ? updateData.status : user.status,
      address: updateData.address !== undefined ? updateData.address : user.address,
      city: updateData.city !== undefined ? updateData.city : user.city,
      state: updateData.state !== undefined ? updateData.state : user.state,
    });

    // Only update password if a new one was provided
    if (updateData.password) {
      await user.update({ password: updateData.password });
    }

    return res.status(200).json({
      success: true,
      message: "User updated successfully!",
      data: transformEnterpriseResponse(user),
    });
  } catch (error) {
    console.error("Error updating user:", error);
    next(error);
  }
};

/**
 * ! DELETE: Remove a user
 */
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await BrotherEnterprise.findByPk(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found!" });
    }
    await user.destroy();
    return res.status(200).json({ success: true, message: "User deleted successfully!" });
  } catch (error) {
    console.error("Error deleting user:", error);
    next(error);
  }
};

module.exports = {
  createBrotherEnterprise,
  getAllBrotherEnterprises,
  getBrotherEnterpriseById,
  getPendingBrotherEnterpriseForActivation,
  updateBrotherEnterprise,
  deleteBrotherEnterprise,
  updateBrotherEnterpriseStatus,
  checkBrotherEnterpriseCredentials,
  changeBrotherEnterprisePassword,
  getBrotherEnterpriseStats,
  getUsersForAttendance,
   registerEnterprise,
  updateUser,
  deleteUser
};