// Albedo is the target mean sRGB reflectance. Roughness is perceptual.
// Size is the repeating area in metres, never the size of the mesh.
// See MATERIALS.md for photo references, substitutions and optical assumptions.
const finishes={
  wallpaper: {base:'#e5e2dc',rough:.82,map:'wall',size:[.39,.39],relief:.17},
  ceiling:   {base:'#e6e4df',rough:.86,map:'wall',size:[.50,.50],relief:.10},
  flooring:  {base:'#dec9ac',rough:.34,map:'boards',size:[2.05,3.10],relief:.25,coat:.24,polish:.205},
  paleOak:   {base:'#c3a27d',rough:.46,map:'veneer',size:[1.12,2.2],relief:.09,coat:.11,polish:.36},
  stair:     {base:'#d1b594',rough:.42,map:'veneer',size:[1.2,1.9],relief:.08,coat:.16,polish:.32},
  walnut:    {base:'#624937',rough:.44,map:'veneer',size:[1.04,2.1],relief:.09,coat:.16,polish:.29},
  rail:      {base:'#583a29',rough:.36,map:'veneer',size:[.63,1.4],relief:.07,coat:.22,polish:.23},
  greyPanel: {base:'#85817b',rough:.53,map:'stone',size:[1.19,1.19],relief:.13,coat:.08,polish:.42},
  bathPanel: {base:'#716a62',contrast:.68,rough:.255,map:'stone',size:[1.35,.32],relief:.08,coat:.44,polish:.12},
  entryTile: {base:'#aeaaa5',contrast:.45,rough:.48,map:'stone',size:[.91,.91],relief:.18},
  wetFloor:  {base:'#c8c2b8',contrast:.28,rough:.61,map:'stone',size:[.74,.74],relief:.09},
  counter:   {base:'#e0ded7',rough:.31,map:'stone',contrast:.15,size:[.60,.60],relief:.027,coat:.12,polish:.28},
  ceramic:   {base:'#e8e6df',rough:.22,ior:1.52,coat:.35,polish:.14},
  resin:     {base:'#e5e1d7',rough:.24,ior:1.49,coat:.27,polish:.16},
  sheet:     {base:'#d8d7d2',rough:.38,ior:1.49},
  sash:      {base:'#302d2b',rough:.36,coat:.14,polish:.25},
  hood:      {base:'#bdbfbe',rough:.38,coat:.12,polish:.31},
  stainless: {base:'#c4c5c6',metal:1,rough:.31,map:'steel',size:[.47,.47],relief:.47},
  aluminum:  {base:'#e8eaea',metal:1,rough:.33},
  chrome:    {base:'#c8c8c7',metal:1,rough:.15},
  glazing:   {base:'#e8f2f5',rough:.055,ior:1.52,opacity:.084},
  obscure:   {base:'#cbd4d5',rough:.54,ior:1.52,opacity:.61},
  acrylic:   {base:'#ece1cd',rough:.56,ior:1.49,opacity:.83},
  screen:    {base:'#e8dfcd',rough:.91,opacity:.82},
  reed:      {base:'#bcb894',rough:.84,size:[.35,.35]},
  balcony:   {base:'#a6a7a4',rough:.77,map:'stone',size:[1.28,1.28],relief:.38}
};
