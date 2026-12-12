import type { PlaceSearchResult, RiskLevel, Snapshot64District } from "./types";

export interface DistrictSearchEntry {
  key: string;
  name_en: string;
  name_bn: string;
  basin_en: string;
  basin_bn: string;
  river_name: string;
  lat: number;
  lon: number;
  is_primary_basin: boolean;
  aliases: string[];
}

export const POPULAR_DISTRICT_KEYS: string[] = ["sunamganj", "sylhet", "kurigram", "sirajganj", "feni", "dhaka", "rajshahi", "khulna", "chittagong", "barisal"];

export const BD_DISTRICT_INDEX: DistrictSearchEntry[] = [
  {
    "key": "bagerhat",
    "name_en": "Bagerhat",
    "name_bn": "বাগেরহাট",
    "basin_en": "Coastal / Sundarbans",
    "basin_bn": "উপকূলীয় / সুন্দরবন",
    "river_name": "Coastal Reach",
    "lat": 22.4449,
    "lon": 89.7479,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "bandarban",
    "name_en": "Bandarban",
    "name_bn": "বান্দরবান",
    "basin_en": "Chattogram Hill Tracts",
    "basin_bn": "পার্বত্য চট্টগ্রাম",
    "river_name": "Chattogram Hill Tracts Reach",
    "lat": 21.7101,
    "lon": 92.2521,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "barguna",
    "name_en": "Barguna",
    "name_bn": "বরগুনা",
    "basin_en": "Coastal / Meghna Estuary",
    "basin_bn": "উপকূলীয় / মেঘনা মোহনা",
    "river_name": "Coastal Reach",
    "lat": 22.1606,
    "lon": 90.143,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "barisal",
    "name_en": "Barisal",
    "name_bn": "বরিশাল",
    "basin_en": "South-Central Estuary",
    "basin_bn": "দক্ষিণ-মধ্যাঞ্চলীয় মোহনা",
    "river_name": "South-Central Estuary Reach",
    "lat": 22.7681,
    "lon": 90.312,
    "is_primary_basin": false,
    "aliases": [
      "barishal",
      "বরিশাল"
    ]
  },
  {
    "key": "bhola",
    "name_en": "Bhola",
    "name_bn": "ভোলা",
    "basin_en": "Lower Meghna Estuary",
    "basin_bn": "নিম্ন মেঘনা মোহনা",
    "river_name": "Lower Meghna Estuary Reach",
    "lat": 22.472,
    "lon": 90.6652,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "bogra",
    "name_en": "Bogra",
    "name_bn": "বগুড়া",
    "basin_en": "Karatoa-Jamuna",
    "basin_bn": "করতোয়া-যমুনা",
    "river_name": "Karatoa-Jamuna Reach",
    "lat": 24.7959,
    "lon": 89.2852,
    "is_primary_basin": false,
    "aliases": [
      "bogura",
      "বগুড়া"
    ]
  },
  {
    "key": "brahamanbaria",
    "name_en": "Brahamanbaria",
    "name_bn": "ব্রাহ্মণবাড়িয়া",
    "basin_en": "Meghna-Titas",
    "basin_bn": "মেঘনা-তিতাস",
    "river_name": "Meghna-Titas Reach",
    "lat": 23.9271,
    "lon": 91.1258,
    "is_primary_basin": false,
    "aliases": [
      "brahmanbaria",
      "b baria",
      "b-baria",
      "ব্রাহ্মণবাড়িয়া"
    ]
  },
  {
    "key": "chandpur",
    "name_en": "Chandpur",
    "name_bn": "চাঁদপুর",
    "basin_en": "Padma-Meghna Confluence",
    "basin_bn": "পদ্মা-মেঘনা সংগম",
    "river_name": "Padma-Meghna Confluence Reach",
    "lat": 23.2709,
    "lon": 90.7946,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "chittagong",
    "name_en": "Chittagong",
    "name_bn": "চট্টগ্রাম",
    "basin_en": "Karnaphuli-Halda",
    "basin_bn": "কর্ণফুলী-হালদা",
    "river_name": "Karnaphuli-Halda Reach",
    "lat": 22.4041,
    "lon": 91.9117,
    "is_primary_basin": false,
    "aliases": [
      "chattogram",
      "ctg",
      "chattagram",
      "চট্টগ্রাম"
    ]
  },
  {
    "key": "chuadanga",
    "name_en": "Chuadanga",
    "name_bn": "চুয়াডাঙ্গা",
    "basin_en": "Southwest / Mathabhanga",
    "basin_bn": "Southwest / Mathabhanga",
    "river_name": "Southwest Reach",
    "lat": 23.5494,
    "lon": 88.8246,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "comilla",
    "name_en": "Cumilla",
    "name_bn": "কুমিল্লা",
    "basin_en": "Eastern Flash (Gumti)",
    "basin_bn": "পূর্বাঞ্চলীয় পাহাড়ি ঢল (গোমতী)",
    "river_name": "Gumti River",
    "lat": 23.46,
    "lon": 91.18,
    "is_primary_basin": true,
    "aliases": [
      "cumilla",
      "কুমিল্লা"
    ]
  },
  {
    "key": "coxs_bazar",
    "name_en": "Cox's Bazar",
    "name_bn": "কক্সবাজার",
    "basin_en": "Bakkhali-Matamuhuri",
    "basin_bn": "বাঁকখালী-মাতামুহুরী",
    "river_name": "Bakkhali-Matamuhuri Reach",
    "lat": 21.5468,
    "lon": 92.0808,
    "is_primary_basin": false,
    "aliases": [
      "coxs bazar",
      "cox bazar",
      "coxbazar",
      "cox's bazar",
      "কক্সবাজার"
    ]
  },
  {
    "key": "dhaka",
    "name_en": "Dhaka",
    "name_bn": "ঢাকা",
    "basin_en": "Buriganga-Turag",
    "basin_bn": "বুড়িগঙ্গা-তুরাগ",
    "river_name": "Buriganga-Turag Reach",
    "lat": 23.8299,
    "lon": 90.2123,
    "is_primary_basin": false,
    "aliases": [
      "dacca",
      "ঢাকা"
    ]
  },
  {
    "key": "dinajpur",
    "name_en": "Dinajpur",
    "name_bn": "দিনাজপুর",
    "basin_en": "Atrai-Punarbhaba",
    "basin_bn": "আত্রাই-পুনর্ভবা",
    "river_name": "Atrai-Punarbhaba Reach",
    "lat": 25.5824,
    "lon": 88.842,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "faridpur",
    "name_en": "Faridpur",
    "name_bn": "ফরিদপুর",
    "basin_en": "Padma-Arial Khan",
    "basin_bn": "পদ্মা-আড়িয়াল খাঁ",
    "river_name": "Padma-Arial Khan Reach",
    "lat": 23.456,
    "lon": 89.8017,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "feni",
    "name_en": "Feni",
    "name_bn": "ফেনী",
    "basin_en": "Eastern Flash (Muhuri)",
    "basin_bn": "পূর্বাঞ্চলীয় পাহাড়ি ঢল (মুহুরী)",
    "river_name": "Muhuri River (Fulgazi)",
    "lat": 23.02,
    "lon": 91.4,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "gaibandha",
    "name_en": "Gaibandha",
    "name_bn": "গাইবান্ধা",
    "basin_en": "Brahmaputra-Jamuna",
    "basin_bn": "ব্রহ্মপুত্র-যমুনা",
    "river_name": "Brahmaputra (Fulchhari)",
    "lat": 25.33,
    "lon": 89.53,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "gazipur",
    "name_en": "Gazipur",
    "name_bn": "গাজীপুর",
    "basin_en": "Turag-Shitalakshya",
    "basin_bn": "তুরাগ-শীতলক্ষ্যা",
    "river_name": "Turag-Shitalakshya Reach",
    "lat": 24.0684,
    "lon": 90.405,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "gopalganj",
    "name_en": "Gopalganj",
    "name_bn": "গোপালগঞ্জ",
    "basin_en": "Madhumati-Beel",
    "basin_bn": "মধুমতী-বিল",
    "river_name": "Madhumati-Beel Reach",
    "lat": 23.1469,
    "lon": 89.9155,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "habiganj",
    "name_en": "Habiganj",
    "name_bn": "হবিগঞ্জ",
    "basin_en": "Surma-Meghna (Haor)",
    "basin_bn": "সুরমা-মেঘনা (হাওর)",
    "river_name": "Kushiyara (Sherpur Reach)",
    "lat": 24.38,
    "lon": 91.41,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "jamalpur",
    "name_en": "Jamalpur",
    "name_bn": "জামালপুর",
    "basin_en": "Brahmaputra-Jamuna",
    "basin_bn": "ব্রহ্মপুত্র-যমুনা",
    "river_name": "Jamuna (Bahadurabad)",
    "lat": 24.92,
    "lon": 89.95,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "jessore",
    "name_en": "Jessore",
    "name_bn": "যশোর",
    "basin_en": "Bhairab-Kobadak",
    "basin_bn": "ভৈরব-কপোতাক্ষ",
    "river_name": "Bhairab-Kobadak Reach",
    "lat": 23.1153,
    "lon": 89.1399,
    "is_primary_basin": false,
    "aliases": [
      "jashore",
      "যশোর"
    ]
  },
  {
    "key": "jhalokati",
    "name_en": "Jhalokati",
    "name_bn": "ঝালকাঠি",
    "basin_en": "Bishkhali-Sugandha",
    "basin_bn": "Bishkhali-Sugandha",
    "river_name": "Bishkhali-Sugandha Reach",
    "lat": 22.5699,
    "lon": 90.1718,
    "is_primary_basin": false,
    "aliases": [
      "jhalokathi",
      "ঝালকাঠি"
    ]
  },
  {
    "key": "jhenaidah",
    "name_en": "Jhenaidah",
    "name_bn": "ঝিনাইদহ",
    "basin_en": "Nabaganga-Kumar",
    "basin_bn": "Nabaganga-Kumar",
    "river_name": "Nabaganga-Kumar Reach",
    "lat": 23.4433,
    "lon": 89.0273,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "joypurhat",
    "name_en": "Joypurhat",
    "name_bn": "জয়পুরহাট",
    "basin_en": "Tulshiganga-Jamuna",
    "basin_bn": "Tulshiganga-Jamuna",
    "river_name": "Tulshiganga-Jamuna Reach",
    "lat": 25.079,
    "lon": 89.0796,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "khagrachhari",
    "name_en": "Khagrachhari",
    "name_bn": "খাগড়াছড়ি",
    "basin_en": "Chengi-Feni Hills",
    "basin_bn": "Chengi-Feni Hills",
    "river_name": "Chengi-Feni Hills Reach",
    "lat": 23.1996,
    "lon": 91.8735,
    "is_primary_basin": false,
    "aliases": [
      "khagrachari",
      "খাগড়াছড়ি"
    ]
  },
  {
    "key": "khulna",
    "name_en": "Khulna",
    "name_bn": "খুলনা",
    "basin_en": "Rupsha-Pasur",
    "basin_bn": "রূপসা-পশুর",
    "river_name": "Rupsha-Pasur Reach",
    "lat": 22.4779,
    "lon": 89.4433,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "kishoreganj",
    "name_en": "Kishoreganj",
    "name_bn": "কিশোরগঞ্জ",
    "basin_en": "Surma-Meghna (Haor)",
    "basin_bn": "সুরমা-মেঘনা (হাওর)",
    "river_name": "Meghna-Dhanu",
    "lat": 24.44,
    "lon": 90.78,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "kurigram",
    "name_en": "Kurigram",
    "name_bn": "কুড়িগ্রাম",
    "basin_en": "Brahmaputra-Jamuna",
    "basin_bn": "ব্রহ্মপুত্র-যমুনা",
    "river_name": "Brahmaputra-Dharla",
    "lat": 25.81,
    "lon": 89.64,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "kushtia",
    "name_en": "Kushtia",
    "name_bn": "কুষ্টিয়া",
    "basin_en": "Ganges-Gorai",
    "basin_bn": "গঙ্গা-গড়াই",
    "river_name": "Ganges-Gorai Reach",
    "lat": 23.8912,
    "lon": 89.0304,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "lakshmipur",
    "name_en": "Lakshmipur",
    "name_bn": "লক্ষ্মীপুর",
    "basin_en": "Lower Meghna",
    "basin_bn": "নিম্ন মেঘনা",
    "river_name": "Lower Meghna Reach",
    "lat": 22.9774,
    "lon": 90.8838,
    "is_primary_basin": false,
    "aliases": [
      "laxmipur",
      "লক্ষ্মীপুর"
    ]
  },
  {
    "key": "lalmonirhat",
    "name_en": "Lalmonirhat",
    "name_bn": "লালমনিরহাট",
    "basin_en": "Teesta-Dharla",
    "basin_bn": "তিস্তা-ধরলা",
    "river_name": "Teesta River (Kaunia)",
    "lat": 25.92,
    "lon": 89.45,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "madaripur",
    "name_en": "Madaripur",
    "name_bn": "মাদারীপুর",
    "basin_en": "Arial Khan-Padma",
    "basin_bn": "আড়িয়াল খাঁ-পদ্মা",
    "river_name": "Arial Khan-Padma Reach",
    "lat": 23.2055,
    "lon": 90.1594,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "magura",
    "name_en": "Magura",
    "name_bn": "মাগুরা",
    "basin_en": "Nabaganga-Madhumati",
    "basin_bn": "Nabaganga-Madhumati",
    "river_name": "Nabaganga-Madhumati Reach",
    "lat": 23.4246,
    "lon": 89.4026,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "manikganj",
    "name_en": "Manikganj",
    "name_bn": "মানিকগঞ্জ",
    "basin_en": "Padma-Jamuna",
    "basin_bn": "পদ্মা-যমুনা",
    "river_name": "Padma-Jamuna Reach",
    "lat": 23.8807,
    "lon": 89.9834,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "maulvibazar",
    "name_en": "Maulvibazar",
    "name_bn": "মৌলভীবাজার",
    "basin_en": "Manu-Kushiyara",
    "basin_bn": "মনু-কুশিয়ারা",
    "river_name": "Manu-Kushiyara Reach",
    "lat": 24.4407,
    "lon": 91.924,
    "is_primary_basin": false,
    "aliases": [
      "moulvibazar",
      "মৌলভীবাজার"
    ]
  },
  {
    "key": "meherpur",
    "name_en": "Meherpur",
    "name_bn": "মেহেরপুর",
    "basin_en": "Bhairab-Southwest",
    "basin_bn": "Bhairab-Southwest",
    "river_name": "Bhairab-Southwest Reach",
    "lat": 23.7926,
    "lon": 88.6799,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "munshiganj",
    "name_en": "Munshiganj",
    "name_bn": "মুন্সীগঞ্জ",
    "basin_en": "Padma-Dhaleshwari",
    "basin_bn": "পদ্মা-ধলেশ্বরী",
    "river_name": "Padma-Dhaleshwari Reach",
    "lat": 23.5337,
    "lon": 90.4514,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "mymensingh",
    "name_en": "Mymensingh",
    "name_bn": "ময়মনসিংহ",
    "basin_en": "Old Brahmaputra",
    "basin_bn": "পুরাতন ব্রহ্মপুত্র",
    "river_name": "Old Brahmaputra Reach",
    "lat": 24.7456,
    "lon": 90.4722,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "naogaon",
    "name_en": "Naogaon",
    "name_bn": "নওগাঁ",
    "basin_en": "Atrai-Choto Jamuna",
    "basin_bn": "আত্রাই-ছোট যমুনা",
    "river_name": "Atrai-Choto Jamuna Reach",
    "lat": 24.865,
    "lon": 88.7668,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "narail",
    "name_en": "Narail",
    "name_bn": "নড়াইল",
    "basin_en": "Chitra-Nabaganga",
    "basin_bn": "Chitra-Nabaganga",
    "river_name": "Chitra-Nabaganga Reach",
    "lat": 23.13,
    "lon": 89.5701,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "narayanganj",
    "name_en": "Narayanganj",
    "name_bn": "নারায়ণগঞ্জ",
    "basin_en": "Shitalakshya-Meghna",
    "basin_bn": "শীতলক্ষ্যা-মেঘনা",
    "river_name": "Shitalakshya-Meghna Reach",
    "lat": 23.7656,
    "lon": 90.5798,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "narsingdi",
    "name_en": "Narsingdi",
    "name_bn": "নরসিংদী",
    "basin_en": "Meghna-Arial Khan",
    "basin_bn": "মেঘনা-আড়িয়াল খাঁ",
    "river_name": "Meghna-Arial Khan Reach",
    "lat": 23.9726,
    "lon": 90.7314,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "natore",
    "name_en": "Natore",
    "name_bn": "নাটোর",
    "basin_en": "Baral-Chalan Beel",
    "basin_bn": "বড়াল-চলনবিল",
    "river_name": "Baral-Chalan Beel Reach",
    "lat": 24.4294,
    "lon": 89.089,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "nawabganj",
    "name_en": "Nawabganj",
    "name_bn": "চাঁপাইনবাবগঞ্জ",
    "basin_en": "Ganges-Mahananda",
    "basin_bn": "গঙ্গা-মহানন্দা",
    "river_name": "Ganges-Mahananda Reach",
    "lat": 24.7929,
    "lon": 88.3412,
    "is_primary_basin": false,
    "aliases": [
      "chapainawabganj",
      "chapai nawabganj",
      "chapai",
      "চাঁপাইনবাবগঞ্জ"
    ]
  },
  {
    "key": "netrokona",
    "name_en": "Netrokona",
    "name_bn": "নেত্রকোণা",
    "basin_en": "Surma-Meghna (Haor)",
    "basin_bn": "সুরমা-মেঘনা (হাওর)",
    "river_name": "Kangsha-Someswari",
    "lat": 24.88,
    "lon": 90.73,
    "is_primary_basin": true,
    "aliases": [
      "netrakona",
      "নেত্রকোণা"
    ]
  },
  {
    "key": "nilphamari",
    "name_en": "Nilphamari",
    "name_bn": "নীলফামারী",
    "basin_en": "Teesta Basin",
    "basin_bn": "তিস্তা অববাহিকা",
    "river_name": "Teesta Basin Reach",
    "lat": 25.9982,
    "lon": 88.9309,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "noakhali",
    "name_en": "Noakhali",
    "name_bn": "নোয়াখালী",
    "basin_en": "Noakhali Coastal",
    "basin_bn": "নোয়াখালী উপকূলীয়",
    "river_name": "Noakhali Coastal Reach",
    "lat": 22.8623,
    "lon": 91.1204,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "pabna",
    "name_en": "Pabna",
    "name_bn": "পাবনা",
    "basin_en": "Padma-Jamuna Confluence",
    "basin_bn": "পদ্মা-যমুনা সংগম",
    "river_name": "Padma-Jamuna Confluence Reach",
    "lat": 24.1189,
    "lon": 89.3771,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "panchagarh",
    "name_en": "Panchagarh",
    "name_bn": "পঞ্চগড়",
    "basin_en": "Mahananda-Karatoya",
    "basin_bn": "Mahananda-Karatoya",
    "river_name": "Mahananda-Karatoya Reach",
    "lat": 26.313,
    "lon": 88.5602,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "patuakhali",
    "name_en": "Patuakhali",
    "name_bn": "পটুয়াখালী",
    "basin_en": "Coastal / Tetulia",
    "basin_bn": "উপকূলীয় / তেঁতুলিয়া",
    "river_name": "Coastal Reach",
    "lat": 22.2504,
    "lon": 90.3517,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "pirojpur",
    "name_en": "Pirojpur",
    "name_bn": "পিরোজপুর",
    "basin_en": "Baleshwar-Kacha",
    "basin_bn": "Baleshwar-Kacha",
    "river_name": "Baleshwar-Kacha Reach",
    "lat": 22.5544,
    "lon": 90.0174,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "rajbari",
    "name_en": "Rajbari",
    "name_bn": "রাজবাড়ী",
    "basin_en": "Ganges-Padma",
    "basin_bn": "গঙ্গা-পদ্মা",
    "river_name": "Ganges-Padma Reach",
    "lat": 23.6918,
    "lon": 89.563,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "rajshahi",
    "name_en": "Rajshahi",
    "name_bn": "রাজশাহী",
    "basin_en": "Ganges-Padma",
    "basin_bn": "গঙ্গা-পদ্মা",
    "river_name": "Ganges-Padma Reach",
    "lat": 24.4953,
    "lon": 88.71,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "rangamati",
    "name_en": "Rangamati",
    "name_bn": "রাঙ্গামাটি",
    "basin_en": "Kaptai-Karnaphuli",
    "basin_bn": "কাপ্তাই-কর্ণফুলী",
    "river_name": "Kaptai-Karnaphuli Reach",
    "lat": 22.8242,
    "lon": 92.3426,
    "is_primary_basin": false,
    "aliases": [
      "rangamoti",
      "রাঙ্গামাটি"
    ]
  },
  {
    "key": "rangpur",
    "name_en": "Rangpur",
    "name_bn": "রংপুর",
    "basin_en": "Teesta-Ghaghat",
    "basin_bn": "তিস্তা-ঘাঘট",
    "river_name": "Teesta-Ghaghat Reach",
    "lat": 25.6114,
    "lon": 89.2193,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "satkhira",
    "name_en": "Satkhira",
    "name_bn": "সাতক্ষীরা",
    "basin_en": "Ichamati-Betna",
    "basin_bn": "Ichamati-Betna",
    "river_name": "Ichamati-Betna Reach",
    "lat": 22.4522,
    "lon": 89.1304,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "shariatpur",
    "name_en": "Shariatpur",
    "name_bn": "শরীয়তপুর",
    "basin_en": "Lower Padma",
    "basin_bn": "নিম্ন পদ্মা",
    "river_name": "Lower Padma Reach",
    "lat": 23.2469,
    "lon": 90.3898,
    "is_primary_basin": false,
    "aliases": []
  },
  {
    "key": "sherpur",
    "name_en": "Sherpur",
    "name_bn": "শেরপুর",
    "basin_en": "Old Brahmaputra Flash",
    "basin_bn": "পুরাতন ব্রহ্মপুত্র ঢল",
    "river_name": "Bhogai-Kangsha",
    "lat": 25.02,
    "lon": 90.02,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "sirajganj",
    "name_en": "Sirajganj",
    "name_bn": "সিরাজগঞ্জ",
    "basin_en": "Brahmaputra-Jamuna",
    "basin_bn": "ব্রহ্মপুত্র-যমুনা",
    "river_name": "Jamuna River",
    "lat": 24.45,
    "lon": 89.7,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "sunamganj",
    "name_en": "Sunamganj",
    "name_bn": "সুনামগঞ্জ",
    "basin_en": "Surma-Meghna (Haor)",
    "basin_bn": "সুরমা-মেঘনা (হাওর)",
    "river_name": "Surma River",
    "lat": 25.07,
    "lon": 91.4,
    "is_primary_basin": true,
    "aliases": [
      "sunamgonj",
      "haor",
      "সুনামগঞ্জ",
      "হাওর"
    ]
  },
  {
    "key": "sylhet",
    "name_en": "Sylhet",
    "name_bn": "সিলেট",
    "basin_en": "Surma-Meghna (Haor)",
    "basin_bn": "সুরমা-মেঘনা (হাওর)",
    "river_name": "Surma-Kushiyara (Amalshid)",
    "lat": 24.9,
    "lon": 91.87,
    "is_primary_basin": true,
    "aliases": [
      "sylet",
      "srihatta",
      "সিলেট"
    ]
  },
  {
    "key": "tangail",
    "name_en": "Tangail",
    "name_bn": "টাঙ্গাইল",
    "basin_en": "Brahmaputra-Jamuna",
    "basin_bn": "ব্রহ্মপুত্র-যমুনা",
    "river_name": "Jamuna (Aricha Reach)",
    "lat": 24.25,
    "lon": 89.92,
    "is_primary_basin": true,
    "aliases": []
  },
  {
    "key": "thakurgaon",
    "name_en": "Thakurgaon",
    "name_bn": "ঠাকুরগাঁও",
    "basin_en": "Tangon-Kulik",
    "basin_bn": "Tangon-Kulik",
    "river_name": "Tangon-Kulik Reach",
    "lat": 25.9699,
    "lon": 88.3616,
    "is_primary_basin": false,
    "aliases": []
  }
];

export function normalizeSearchQuery(input: string): string {
  return input.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

function entryTerms(d: DistrictSearchEntry): { primary: string[]; secondary: string[] } {
  const key = normalizeSearchQuery(d.key);
  const nameEn = normalizeSearchQuery(d.name_en);
  const nameBn = normalizeSearchQuery(d.name_bn);
  const primary = [nameEn, nameBn, key, ...d.aliases.map(normalizeSearchQuery)];
  if (nameEn.includes("ganj")) primary.push(nameEn.replaceAll("ganj", "gonj"));
  if (nameEn.includes("gonj")) primary.push(nameEn.replaceAll("gonj", "ganj"));
  const secondary = [
    normalizeSearchQuery(d.basin_en),
    normalizeSearchQuery(d.basin_bn),
    normalizeSearchQuery(d.river_name),
  ];
  return { primary, secondary };
}

function scoreEntry(q: string, d: DistrictSearchEntry): number | null {
  const { primary, secondary } = entryTerms(d);
  if (primary.some((t) => t === q)) return 0;
  if (primary.some((t) => t.startsWith(q) || t.split(" ").some((w) => w.startsWith(q)))) return 1;
  if (primary.some((t) => t.includes(q))) return 2;
  if (secondary.some((t) => t.startsWith(q) || t.split(" ").some((w) => w.startsWith(q)))) return 3;
  if (secondary.some((t) => t.includes(q))) return 4;
  return null;
}

function toResult(d: DistrictSearchEntry, level?: RiskLevel): PlaceSearchResult {
  return {
    id: `dist-${d.key}`,
    name: d.name_en,
    name_bn: d.name_bn,
    basin: d.basin_en,
    basin_bn: d.basin_bn,
    subtitle: `${d.basin_en} · District`,
    subtitle_bn: `${d.basin_bn} · জেলা`,
    lat: d.lat,
    lon: d.lon,
    district_key: d.key,
    source: "district",
    level,
  };
}

export function searchLocalDistricts(
  query: string,
  snapshot64: Snapshot64District[] = [],
  limit = 10
): PlaceSearchResult[] {
  const q = normalizeSearchQuery(query);
  const riskMap = new Map<string, RiskLevel>();
  for (const s of snapshot64) {
    riskMap.set(s.district, s.level);
  }

  if (!q) {
    const byKey = new Map(BD_DISTRICT_INDEX.map((d) => [d.key, d]));
    const picked: DistrictSearchEntry[] = [];
    const seen = new Set<string>();

    const riskRank = (lvl?: RiskLevel) => (lvl === "High" ? 0 : lvl === "Medium" ? 1 : 2);
    const activeElevated = [...snapshot64]
      .filter((s) => s.level === "High" || s.level === "Medium")
      .sort((a, b) => riskRank(a.level) - riskRank(b.level) || b.probability - a.probability);

    for (const s of activeElevated) {
      const entry = byKey.get(s.district);
      if (entry && !seen.has(entry.key)) {
        picked.push(entry);
        seen.add(entry.key);
      }
    }
    for (const key of POPULAR_DISTRICT_KEYS) {
      const entry = byKey.get(key);
      if (entry && !seen.has(entry.key)) {
        picked.push(entry);
        seen.add(entry.key);
      }
    }
    return picked.slice(0, limit).map((d) => toResult(d, riskMap.get(d.key)));
  }

  const scored: Array<{ rank: number; primaryBasin: number; entry: DistrictSearchEntry }> = [];
  for (const d of BD_DISTRICT_INDEX) {
    const rank = scoreEntry(q, d);
    if (rank !== null) {
      scored.push({ rank, primaryBasin: d.is_primary_basin ? 0 : 1, entry: d });
    }
  }
  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.primaryBasin - b.primaryBasin ||
      a.entry.name_en.localeCompare(b.entry.name_en)
  );
  return scored.slice(0, limit).map((item) => toResult(item.entry, riskMap.get(item.entry.key)));
}
