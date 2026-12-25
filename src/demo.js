export const exampleRecords = [
  { title: "Soft Focus", artist: "The After Hours", year: 1978, label: "Field Notes", catno: "FN-014", genres: ["Jazz", "Soul"], color: "#b54b33" },
  { title: "Night Bus", artist: "Crossing Signals", year: 1984, label: "Open Circuit", catno: "OC-03", genres: ["Electronic", "Ambient"], color: "#4b5d68" },
  { title: "Greenhouse", artist: "Mara Vale", year: 1972, label: "Leaf Tone", catno: "LT-008", genres: ["Folk"], color: "#52613f" },
  { title: "In the Margins", artist: "The Paper Planes", year: 1990, label: "Small Hours", catno: "SH-21", genres: ["Rock"], color: "#b48037" },
  { title: "Westbound", artist: "Lena Pierce", year: 1980, label: "Field Notes", catno: "FN-022", genres: ["Jazz"], color: "#6c5160" },
  { title: "Form and Color", artist: "Studio Meridian", year: 1988, label: "Open Circuit", catno: "OC-19", genres: ["Electronic"], color: "#738071" },
].map((record, index) => ({ ...record, key: "demo-" + index, format: "Vinyl", vinyl: true }));
