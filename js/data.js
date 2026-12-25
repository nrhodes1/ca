/* Made-up sample project. No real project, firm, or product is described here. */
const DATA = {
  project: "Alder Creek Library (sample project)",

  rooms: [
    ["Room 101", "Entry vestibule", 480, 420, 170, 220],
    ["Room 102", "Reading room", 150, 120, 500, 300],
    ["Room 103", "Children's room", 150, 420, 330, 220],
    ["Room 104", "Staff workroom", 650, 120, 400, 200],
    ["Room 105", "Restroom", 650, 320, 200, 150],
    ["Room 106", "Mechanical", 850, 320, 200, 150],
    ["Room 107", "Community room", 650, 470, 400, 170]
  ],

  sheets: [
    ["A-101", "Floor plan"],
    ["A-201", "South elevation"],
    ["A-301", "Wall section"],
    ["A-501", "Exterior details"],
    ["A-601", "Door schedule"]
  ],

  /* notes: [text, x, y] where x,y is the leader target inside the detail */
  regions: [
    { id: "1/A-201", title: "South elevation", box: [40, 60, 1120, 600],
      text: "Aluminum storefront at Rooms 101, 103, 107. Prefinished metal coping at parapet. Entry door 101A. See 4/A-501 for coping and 1/A-501 for storefront sill." },
    { id: "1/A-301", title: "Wall section at storefront", box: [40, 30, 1120, 670],
      text: "Typical section at Room 103. TPO roof membrane over tapered insulation. Storefront sill 1/A-501, storefront head 2/A-501, parapet coping 4/A-501." },
    { id: "1/A-501", title: "Storefront sill", box: [15, 15, 380, 355], where: "Rooms 101, 103, 107",
      notes: [["Insulating glass unit, 08 80 00", 96, 60], ["Aluminum storefront sill with thermal break", 96, 168],
              ["Sill pan flashing with end dams, full width of opening", 60, 206], ["Sealant and backer rod, interior and exterior", 48, 214],
              ["Fluid-applied air barrier, lap under sill pan", 40, 262], ["Weep holes, keep clear", 74, 190]] },
    { id: "2/A-501", title: "Storefront head", box: [410, 15, 380, 355], where: "Rooms 101, 103, 107",
      notes: [["Steel lintel, see structural", 90, 70], ["Head flashing with drip edge and end dams", 46, 128],
              ["Self-adhered flashing, lap over head flashing", 40, 96], ["Sealant and backer rod", 66, 142],
              ["Aluminum storefront head, allow for deflection", 96, 170]] },
    { id: "3/A-501", title: "Storefront jamb", box: [805, 15, 380, 355], where: "Rooms 101, 103, 107",
      notes: [["Polyurethane sealant and backer rod at perimeter", 104, 122], ["Shim and anchor at 18 in. on center", 118, 160],
              ["Air barrier returned into rough opening", 92, 98], ["Aluminum storefront jamb", 146, 160],
              ["Wood blocking, treated", 60, 160]] },
    { id: "4/A-501", title: "Parapet coping", box: [15, 385, 380, 355], where: "Room 102, Room 103",
      notes: [["Prefinished aluminum coping, 0.050 in., slope to roof", 90, 66], ["Continuous cleat, 22 gauge galvanized", 48, 104],
              ["Self-adhered flashing over blocking", 80, 84], ["Treated wood blocking", 90, 104],
              ["TPO membrane flashing up and over parapet", 140, 170], ["Tapered insulation, R-30 minimum", 160, 262]] },
    { id: "5/A-501", title: "Entry door threshold", box: [410, 385, 380, 355], where: "Room 101, Door 101A",
      notes: [["Aluminum threshold, 1/2 in. maximum height, set in sealant", 90, 214], ["Door sweep", 96, 192],
              ["Aluminum entrance door 101A", 96, 100], ["Sloped concrete walk, 2 percent maximum", 38, 240],
              ["Walk-off mat, recessed", 156, 232]] },
    { id: "6/A-501", title: "Roof drain and overflow", box: [805, 385, 380, 355], where: "Room 102, Room 104",
      notes: [["Primary roof drain with cast iron strainer", 66, 150], ["Overflow drain, inlet 2 in. above primary", 136, 128],
              ["TPO membrane clamped at drain ring", 92, 176], ["Tapered insulation sump, 4 ft square", 100, 200]] },
    { id: "Door 101A", title: "Aluminum entrance pair", sheet: "A-601", row: 0, text: "Room 101. 6'-0\" x 7'-0\". Aluminum entrance door in storefront. Hardware set 1: continuous hinges, panic device, closer, threshold, sweep. Detail 5/A-501." },
    { id: "Door 101B", title: "Inner vestibule pair", sheet: "A-601", row: 1, text: "Room 101. 6'-0\" x 7'-0\". Aluminum entrance door. Hardware set 2: continuous hinges, push pull, closer." },
    { id: "Door 104A", title: "Staff workroom", sheet: "A-601", row: 2, text: "Room 104. 3'-0\" x 7'-0\". Wood door in hollow metal frame. Hardware set 3: hinges, card reader lockset, closer." },
    { id: "Door 105A", title: "Restroom", sheet: "A-601", row: 3, text: "Room 105. 3'-0\" x 7'-0\". Wood door in hollow metal frame. Hardware set 4: hinges, privacy lockset, closer, kick plate." },
    { id: "Door 106A", title: "Mechanical", sheet: "A-601", row: 4, text: "Room 106. 3'-0\" x 7'-0\". 45 minute fire rated hollow metal door. Hardware set 5: hinges, storeroom lockset, closer, smoke gasketing." }
  ],

  specs: [
    ["01 33 00", "Submittal procedures", [
      ["1.3.A", "Allow 10 business days for review of each submittal. Allow 15 business days where a consultant's review is required."],
      ["1.3.B", "Identify every deviation from the contract documents on the submittal cover sheet. Approval does not extend to deviations that were not identified."],
      ["1.4.A", "Deliver physical samples for finish and color selection. Electronic images are not accepted for color review."]]],
    ["07 27 26", "Fluid-applied air barrier", [
      ["1.4.A", "Mockup: build a wall mockup including air barrier, storefront sill, and flashing transitions before starting exterior work."],
      ["2.1.A", "Fluid-applied membrane, vapor permeable, 40 mils minimum dry film thickness."],
      ["2.2.A", "Self-adhered flashing: 40 mil rubberized asphalt with cross-laminated film, compatible with the fluid-applied air barrier."],
      ["3.2.A", "Substrate must be dry, clean, and above 40 degrees F at application."],
      ["3.3.B", "Return the air barrier into rough openings and lap under sill pan flashing 4 inches minimum. Lap in shingle fashion to shed water."]]],
    ["07 54 23", "TPO roofing", [
      ["2.1.A", "TPO membrane: 60 mil, white, fabric reinforced, fully adhered."],
      ["2.3.A", "Roof insulation: polyisocyanurate, tapered 1/4 inch per foot, R-25 minimum average."],
      ["3.4.A", "Extend membrane flashing up and over the parapet and fasten to the outside face under the coping."],
      ["3.4.C", "Roof drains: clamp the membrane in the drain ring with water block sealant. Provide a 4 foot square sump."],
      ["3.6.A", "Flood test or electronic leak detection before covering any part of the roof membrane."],
      ["1.8.A", "Warranty: 20 year manufacturer's no dollar limit warranty."]]],
    ["07 62 00", "Sheet metal flashing and trim", [
      ["2.1.A", "Aluminum coping: 0.050 inch prefinished aluminum, fluoropolymer finish."],
      ["2.1.C", "Stainless steel: Type 304, 24 gauge, for concealed flashing."],
      ["2.3.B", "Continuous cleats: same metal as the flashing, one gauge heavier. Do not use dissimilar metals in contact."],
      ["3.1.D", "Coping joints: 10 foot maximum spacing with concealed splice plate set in sealant."]]],
    ["07 92 00", "Joint sealants", [
      ["1.5.A", "Adhesion testing: perform a field pull test for each sealant and substrate combination before installation."],
      ["2.2.A", "Exterior perimeter joints at storefront and windows: single-component neutral-cure silicone sealant, 50 percent movement."],
      ["2.2.B", "Interior joints subject to movement: single-component polyurethane sealant."],
      ["2.4.A", "Backer rod: closed-cell polyethylene, 25 percent larger than the joint width."],
      ["3.3.A", "Joint depth: one half of the joint width, 1/4 inch minimum. Do not apply sealant below 40 degrees F."]]],
    ["08 41 13", "Aluminum entrances and storefronts", [
      ["1.3.B", "Shop drawings: show elevations, anchors, sill pan flashing, end dams, weeps, and sealant joints."],
      ["1.6.A", "Field water test: test two storefront openings for water penetration before interior finishes begin."],
      ["2.2.A", "Framing: thermally broken extruded aluminum storefront, 2 by 4-1/2 inches, clear anodized finish."],
      ["2.4.A", "Sill pan flashing: 0.040 inch formed aluminum with 1 inch upturned back leg and end dams."],
      ["2.5.A", "Entrance doors: medium stile aluminum door, 1-3/4 inches thick, with adjustable sweep."],
      ["3.2.C", "Set the sill pan in continuous sealant. Seal end dams and fasteners watertight. Keep weep holes clear."],
      ["3.2.E", "Shim and anchor framing at 18 inches on center maximum. Do not fasten through the sill pan."]]],
    ["08 71 00", "Door hardware", [
      ["2.2.A", "Hinges: continuous geared aluminum hinge at every exterior aluminum entrance door."],
      ["2.5.A", "Panic device: rim type, narrow stile, stainless steel finish."],
      ["2.6.B", "Closer: surface mounted, adjustable, 5 pounds maximum opening force at interior accessible doors."],
      ["2.8.A", "Threshold: aluminum, 1/2 inch maximum height, beveled, accessible."],
      ["2.9.A", "Card reader and electrified lockset: coordinate power and access control with electrical."]]],
    ["08 80 00", "Glazing", [
      ["2.2.A", "Insulating glass unit: 1 inch, low-e coating on surface 2, argon filled."],
      ["2.2.C", "Tempered safety glazing at doors, sidelights, and glass within 18 inches of the floor."],
      ["3.1.B", "Set glass on neoprene setting blocks at quarter points. Do not block weep holes."]]]
  ],

  docs: [
    { id: "Addendum 1", type: "Change", title: "Roof insulation value", date: "2026-03-12", status: "Issued",
      text: "Revise roof insulation to R-30 minimum average. Applies to 07 54 23, 2.3.A.",
      changes: [["07 54 23, 2.3.A", "R-25 minimum average", "R-30 minimum average"]] },
    { id: "ASI-01", type: "Change", title: "Storefront sill pan material", date: "2026-08-20", status: "Issued",
      text: "Following RFI-007, change the storefront sill pan from formed aluminum to stainless steel with welded end dams. Applies to 1/A-501 and 08 41 13, 2.4.A at Rooms 101, 103, 107.",
      changes: [["08 41 13, 2.4.A", "0.040 inch formed aluminum with end dams", "24 gauge Type 304 stainless steel with welded end dams"],
                ["1/A-501", "Sill pan flashing with end dams", "Stainless steel sill pan flashing with welded end dams, 1-1/2 in. back leg"]] },
    { id: "ASI-02", type: "Change", title: "Entry door 101A operator", date: "2026-10-02", status: "Issued",
      text: "Add an automatic operator and actuator to Door 101A in response to RFI-015. Closer is deleted at the operator leaf. Coordinate power at Room 101.",
      changes: [["Door 101A", "Surface closer on both leaves", "Automatic operator on the active leaf, closer on the inactive leaf"]] },
    { id: "RFI-007", type: "RFI", title: "End dams at storefront sill pan", date: "2026-08-04", status: "Answered",
      text: "Detail 1/A-501 calls for end dams at the sill pan. The fabricator cannot weld 0.040 aluminum end dams reliably. Is a sealed end dam acceptable?",
      answer: "Sealed end dams are not acceptable. Provide a stainless steel pan with welded end dams. See ASI-01." },
    { id: "RFI-012", type: "RFI", title: "Coping cleat metal", date: "2026-09-09", status: "Answered",
      text: "4/A-501 shows a galvanized cleat with an aluminum coping. The sheet metal specification prohibits dissimilar metals in contact. Please confirm the cleat material.",
      answer: "Provide an aluminum cleat, 0.063 inch, per 07 62 00, 2.3.B. The galvanized note on the detail does not apply." },
    { id: "RFI-015", type: "RFI", title: "Opening force at entry door", date: "2026-09-22", status: "Answered",
      text: "The closer specified for Door 101A will not meet the owner's accessibility request with the wind load at this entry. Is an automatic operator required?",
      answer: "Yes. See ASI-02." },
    { id: "RFI-019", type: "RFI", title: "Perimeter sealant at storefront", date: "2026-12-18", status: "Open", isNew: true,
      text: "The jamb detail notes polyurethane sealant around the storefront perimeter, but our sealant installer reads the specification as silicone at exterior joints. Which one governs? Installation is planned for the south wall in early January." },
    { id: "RFI-021", type: "RFI", title: "Overflow drain height", date: "2026-12-21", status: "Open", isNew: true,
      text: "With the thicker tapered insulation, the overflow inlet height at the roof drain is not clear. Is the 2 inch dimension measured from the membrane or from the primary drain strainer?" },
    { id: "Submittal 08 41 13-001", type: "Submittal", title: "Storefront shop drawings", date: "2026-09-30", status: "Approved as noted",
      text: "Shop drawings for aluminum storefront framing at Rooms 101, 103, 107. Reviewer note: show welded end dams and stainless sill pan per ASI-01. Confirm anchor spacing of 18 inches." },
    { id: "Submittal 07 92 00-001", type: "Submittal", title: "Joint sealant product data", date: "2026-12-14", status: "In review",
      text: "Product data for joint sealants. Submitted: single-component polyurethane sealant for all interior and exterior joints. No deviations were identified on the cover sheet." },
    { id: "CO-03", type: "Change", title: "Stainless sill pans", date: "2026-10-15", status: "Executed",
      text: "Cost change for the stainless steel sill pan flashing directed by ASI-01. Three storefront openings." }
  ],

  notes: [
    { id: "FN-001", type: "Field note", title: "End dams at children's room sill", date: "2026-12-10", status: "Open", room: "Room 103", pin: [300, 632],
      text: "Two sill pans set at the storefront. End dams are sealed, not welded. Asked the superintendent to hold the framing.", refs: ["ASI-01", "RFI-007"] },
    { id: "FN-002", type: "Field note", title: "Coping cleat installed", date: "2026-12-10", status: "Resolved", room: "Room 102", pin: [170, 170],
      text: "Aluminum cleat in place along the west parapet. Matches the RFI response.", refs: ["RFI-012"] }
  ]
};
if (typeof module !== "undefined") module.exports = DATA;
