import { createObjectsView } from "./views/objects.js";
import { createPlanView } from "./views/plan.js";
import { createReportsView } from "./views/reports.js";

export function createViews(React, formatValue) {
  return {
    ObjectsView: createObjectsView(React),
    PlanView: createPlanView(React),
    ReportsView: createReportsView(React, formatValue),
  };
}
