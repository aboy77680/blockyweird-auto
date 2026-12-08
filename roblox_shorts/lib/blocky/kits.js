// Shipped kits (v3.8): free CC0 model packs that come with the skill in kits/, listed in kits/index.json
// (built by tools/kit-import-kaykit.py and tools/fbx-to-glb.mjs). They load like any fetched model (models.js) but are
// never downloaded, so every room and every story prop below works offline.
//   KayKit Furniture Bits + Restaurant Bits (Kay Lousberg, CC0), Free Kitchen Asset Pack (styloo, CC0)
// KIT_ROOM adds them to the room pieces (places.js ROOM_MODELS): the video's seed picks among all the choices, so rooms
// differ between videos. KIT_THING turns a word in a shot's "has" (or an insert's "thing") into a real model.

export const KIT_ROOM = {
  sofa: ['kk-couch', 'kk-couch_pillows'],
  armchair: ['kk-armchair', 'kk-armchair_pillows'],
  bed: ['kk-bed_double_A', 'kk-bed_double_B', 'kk-bed_single_A', 'kk-bed_single_B'],
  bookshelf: ['kk-shelf_B_large_decorated', 'kk-shelf_A_big'],
  cabinet: ['kk-cabinet_medium_decorated', 'kk-cabinet_small_decorated'],
  lamp: ['kk-lamp_standing', 'sty-lamp'],
  plant: ['kk-cactus_medium_A', 'kk-cactus_medium_B'],
  rug: ['kk-rug_rectangle_A', 'kk-rug_rectangle_stripes_A', 'kk-rug_oval_A'],
  art: ['kk-pictureframe_large_A', 'kk-pictureframe_large_B'],
  coffee: ['kk-table_low'],
  dining: ['kk-table_medium_long', 'kk-kitchentable_A_large_decorated', 'sty-table'],
  chair: ['kk-chair_A_wood', 'kk-chair_B_wood', 'kk-kaykit-restaurant-chair_A', 'sty-chair1', 'sty-chair2'],
  barstool: ['kk-chair_stool', 'sty-barchair', 'sty-barchair2'],
  fridge: ['kk-fridge_A_decorated', 'kk-fridge_B', 'sty-fridge'],
  counter: ['kk-kitchencounter_straight_A_decorated', 'kk-kitchencounter_straight_B', 'sty-workplan_002'],
  sink: ['kk-kitchencounter_sink_backsplash', 'kk-kitchentable_sink'],
  stove: ['kk-stove_multi_decorated', 'kk-stove_single', 'sty-gazini_re'],
  trash: ['sty-trash'],
}

export const KIT_THING = {
  // food
  burger: 'kk-food_burger', hamburger: 'kk-food_burger', 'veggie burger': 'kk-food_vegetableburger', stew: 'kk-stew_bowl', dinner: 'kk-food_dinner',
  steak: 'kk-food_ingredient_steak', ham: 'kk-food_ingredient_ham', cheese: 'kk-food_ingredient_cheese', carrot: 'kk-food_ingredient_carrot',
  tomato: 'kk-food_ingredient_tomato', onion: 'kk-food_ingredient_onion', potato: 'kk-food_ingredient_potato', lettuce: 'kk-food_ingredient_lettuce',
  bun: 'kk-food_ingredient_bun', 'mashed potato': 'kk-food_ingredient_potato_mashed', 'burnt burger': 'kk-food_ingredient_burger_trash',
  // kitchen things
  plate: 'kk-plate', 'dirty plate': 'kk-plate_dirty', bowl: 'kk-bowl', 'stew bowl': 'kk-stew_bowl', knife: 'kk-knife', 'cutting board': 'kk-cuttingboard',
  pan: 'sty-poele', 'frying pan': 'sty-poele', pot: 'kk-pot_A', 'cooking pot': 'kk-pot_large', ketchup: 'kk-ketchup', mustard: 'kk-mustard', menu: 'kk-menu',
  'paper towel': 'kk-papertowel', jar: 'kk-jar_A_medium', crate: 'kk-crate', spoon: 'sty-spoon', fork: 'sty-fork', glass: 'sty-glassnormal',
  'martini glass': 'sty-glassmartini', strainer: 'sty-strainerred', 'fly swatter': 'sty-tapetteamouche', 'sticky note': 'sty-postit',
  'washing machine': 'sty-whashing_machine', 'dish rack': 'kk-dishrack_plates',
  // home things
  book: 'kk-book_single', books: 'kk-book_set', pillow: 'kk-pillow_A', cactus: 'kk-cactus_small_A', 'picture frame': 'kk-pictureframe_standing_A',
  'table lamp': 'kk-lamp_table', 'floor lamp': 'kk-lamp_standing', rug: 'kk-rug_oval_A', stool: 'kk-chair_stool',
}
