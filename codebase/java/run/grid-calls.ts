// What code sets on grid data and layouts, directly and through the factories.

import type { GridData, GridLayout } from "../widgets.ts";
import { type Factory, Unknown, type Value, widgetOf } from "./values.ts";

const GRID_DATA_FIELDS: Record<string, keyof GridData> = {
  horizontalAlignment: "hAlign",
  verticalAlignment: "vAlign",
  grabExcessHorizontalSpace: "hGrab",
  grabExcessVerticalSpace: "vGrab",
  horizontalSpan: "hSpan",
  verticalSpan: "vSpan",
  widthHint: "width",
  heightHint: "height",
  minimumWidth: "width",
  minimumHeight: "height",
  horizontalIndent: "indent",
  verticalIndent: "vIndent",
  exclude: "exclude",
};

export const gridDataField = (data: GridData, name: string): Value => (GRID_DATA_FIELDS[name] ? data[GRID_DATA_FIELDS[name]] : new Unknown(name));

export function setGridData(data: GridData, name: string, value: Value): void {
  const field = GRID_DATA_FIELDS[name];
  if (field && typeof value === typeof data[field]) Object.assign(data, { [field]: value });
}

export function setLayout(layout: GridLayout, name: string, value: Value): void {
  if (name === "topControl") layout.topControl = widgetOf(value);
  else if (name === "makeColumnsEqualWidth") layout.equal = value === true;
  if (typeof value !== "number") return;
  if (name === "numColumns") layout.columns = value;
  else if (name === "marginWidth") Object.assign(layout, { left: value, right: value });
  else if (name === "marginHeight") Object.assign(layout, { top: value, bottom: value });
  else if (name === "marginLeft") layout.left += value;
  else if (name === "marginRight") layout.right += value;
  else if (name === "marginTop") layout.top += value;
  else if (name === "marginBottom") layout.bottom += value;
  else if (name === "horizontalSpacing") layout.hGap = value;
  else if (name === "verticalSpacing") layout.vGap = value;
  else if (name === "spacing") Object.assign(layout, { hGap: value, vGap: value });
}

const numberOr = (value: Value, otherwise: number): number => (typeof value === "number" ? value : otherwise);

/** The steps of a GridDataFactory, each with what it is given. */
const GRID_DATA_STEPS: Record<string, (data: GridData, args: Value[]) => void> = {
  grab: (data, [across, down]) => Object.assign(data, { hGrab: across !== false, vGrab: down !== false }),
  align: (data, [across, down]) => Object.assign(data, { hAlign: numberOr(across, data.hAlign), vAlign: numberOr(down, data.vAlign) }),
  span: (data, [columns, rows]) => Object.assign(data, { hSpan: numberOr(columns, 1), vSpan: numberOr(rows, 1) }),
  hint: (data, [width, height]) => Object.assign(data, { width: numberOr(width, -1), height: numberOr(height, -1) }),
  minSize: (data, [width, height]) =>
    Object.assign(data, { width: Math.max(data.width, numberOr(width, -1)), height: Math.max(data.height, numberOr(height, -1)) }),
  indent: (data, [left, top]) => Object.assign(data, { indent: numberOr(left, 0), vIndent: numberOr(top, 0) }),
  exclude: (data, [isExcluded]) => Object.assign(data, { exclude: isExcluded === true }),
};

/** The steps of a GridLayoutFactory. */
const LAYOUT_STEPS: Record<string, (layout: GridLayout, args: Value[]) => void> = {
  numColumns: (layout, [count]) => Object.assign(layout, { columns: Math.max(1, numberOr(count, 1)) }),
  equalWidth: (layout, [isEqual]) => Object.assign(layout, { equal: isEqual === true }),
  margins: (layout, [side, end]) =>
    Object.assign(layout, { left: numberOr(side, 0), right: numberOr(side, 0), top: numberOr(end, 0), bottom: numberOr(end, 0) }),
  extendedMargins: (layout, [left, right, top, bottom]) =>
    Object.assign(layout, {
      left: layout.left + numberOr(left, 0),
      right: layout.right + numberOr(right, 0),
      top: layout.top + numberOr(top, 0),
      bottom: layout.bottom + numberOr(bottom, 0),
    }),
  spacing: (layout, [across, down]) => Object.assign(layout, { hGap: numberOr(across, layout.hGap), vGap: numberOr(down, layout.vGap) }),
};

export function factoryCall(factory: Factory, name: string, args: Value[]): Value {
  const { of } = factory;
  if (name === "applyTo") {
    const widget = widgetOf(args[0]);
    if (widget && of.t === "gridData") widget.gridData = { ...of };
    else if (widget && of.t === "layout") widget.layout = { ...of };
    return undefined;
  }
  if (name === "create") return { ...of };
  if (name === "copy") return { t: "factory", of: { ...of } };
  if (of.t === "gridData") GRID_DATA_STEPS[name]?.(of, args);
  else LAYOUT_STEPS[name]?.(of, args);
  return factory;
}
