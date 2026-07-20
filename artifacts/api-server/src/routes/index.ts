import { Router, type IRouter } from "express";
import healthRouter from "./health";
import templatesRouter from "./templates";
import jobsRouter from "./jobs";

const router: IRouter = Router();

router.use(healthRouter);
router.use(templatesRouter);
router.use(jobsRouter);

export default router;
