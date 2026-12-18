import { Router } from "express";
import authRouter from "./auth.route.js";
import userRouter from "./user.route.js";
import { productRouter, adminProductRouter } from "./product.route.js";
import productOptionRouter from "./product-option.route.js";
import productVariantRouter from "./product-variant.route.js";
import productImageRouter from "./product-image.route.js";
import { publicCategoryRouter, adminCategoryRouter } from "./category.route.js";
import { publicCollectionRouter, adminCollectionRouter } from "./collection.route.js";
import inventoryRouter from "./inventory.route.js";
import cartRouter from "./cart.route.js";
import { publicVoucherRouter, adminVoucherRouter } from "./voucher.route.js";
import orderRouter from "./order.route.js";
import adminOrderRouter from "./admin-order.route.js";
import adminRefundRouter from "./admin-refund.route.js";
import adminUserRouter from "./admin-user.route.js";
import adminDashboardRouter from "./admin-dashboard.route.js";
import paymentRouter from "./payment.route.js";
import uploadRouter from "./upload.route.js";
import { publicBannerRouter, adminBannerRouter } from "./banner.route.js";
import adminNotificationRouter from "./admin-notification.route.js";
import administrativeAddressRouter from "./administrative-address.route.js";
import contactRouter from "./contact.route.js";
import adminAuditLogRouter from "./admin-audit-log.route.js";
import { adminHomepageRouter, publicHomepageRouter } from "./homepage-section.route.js";

const router = Router();
router.get("/health", (req, res) => res.json({ success: true, code: "HEALTHY", message: "OK", data: { status: "up" } }));
router.use("/auth", authRouter);
router.use("/users", userRouter);
router.use("/banners", publicBannerRouter);
router.use("/admin/banners", adminBannerRouter);
router.use("/homepage", publicHomepageRouter);
router.use("/admin/homepage", adminHomepageRouter);
router.use("/products", productRouter);
router.use("/admin/products", adminProductRouter);

// Specific admin paths must run before the routers mounted at "/admin".
// Those routers have auth middleware and would otherwise authenticate requests
// even when their route does not match.
router.use("/admin/users", adminUserRouter);
router.use("/admin/dashboard", adminDashboardRouter);
router.use("/admin/notifications", adminNotificationRouter);
router.use("/admin/uploads", uploadRouter);

router.use("/admin", productOptionRouter);
router.use("/admin", productVariantRouter);
router.use("/admin", productImageRouter);
router.use("/categories", publicCategoryRouter);
router.use("/admin", adminCategoryRouter);
router.use("/collections", publicCollectionRouter);
router.use("/admin", adminCollectionRouter);
router.use("/admin", inventoryRouter);
router.use("/cart", cartRouter);
router.use("/vouchers", publicVoucherRouter);
router.use("/admin", adminVoucherRouter);
router.use("/orders", orderRouter);
router.use("/admin", adminOrderRouter);
router.use("/admin", adminRefundRouter);
router.use("/admin", adminAuditLogRouter);
router.use("/addresses/administrative", administrativeAddressRouter);
router.use("/contact", contactRouter);
router.use("/payments", paymentRouter);

export default router;
