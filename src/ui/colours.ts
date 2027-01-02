/** Colours by seat. ui/peoples.ts sets them to each people's own when a match is drawn. */
export const MAP_COLOURS = ["#08827a", "#bd3f14", "#4f3fb8", "#55801f", "#8c1c4a", "#2f5fb3", "#8a5a00", "#262b3d"];
export const PANEL_COLOURS = ["#1fb5a5", "#e2703a", "#8f86f0", "#a3cc5a", "#f07aa8", "#7fa9f2", "#e8b23a", "#cdc6da"];
/** Free Cities are pale. The two powers, whose owner numbers are -2 and -3, are steel and soot. */
export const mapColour = (o: number) => (o >= 0 ? MAP_COLOURS[o] : o === -2 ? "#5d6b80" : o === -3 ? "#1c1820" : "#fff3da");
export const panelColour = (o: number) => (o >= 0 ? PANEL_COLOURS[o] : o === -2 ? "#b9c4d4" : o === -3 ? "#8d8490" : "#fff3da");
