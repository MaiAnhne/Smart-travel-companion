// Group individual destinations by travel area, even across merged province boundaries.
const areas = {
  "Miền Bắc": {
    "Đông Bắc": "ha-giang cao-bang ba-be lang-son ha-long co-to",
    "Tây Bắc": "lai-chau dien-bien sapa ta-xua mu-cang-chai moc-chau mai-chau",
    "Đồng bằng sông Hồng": "ha-noi bac-ninh hung-yen ninh-binh cat-ba",
  },
  "Miền Trung": {
    "Bắc Trung Bộ": "pu-luong nghe-an ha-tinh phong-nha hue",
    "Duyên hải Nam Trung Bộ": "da-nang hoi-an ly-son quy-nhon phu-yen nha-trang mui-ne",
    "Tây Nguyên": "da-lat buon-ma-thuot",
  },
  "Miền Nam": {
    "Đông Nam Bộ": "ho-chi-minh tay-ninh dong-nai con-dao",
    "Đồng bằng sông Cửu Long": "an-giang can-tho dong-thap vinh-long ca-mau phu-quoc",
  },
};

export const regions = Object.keys(areas);
export const foodAreas = {};
const subareas = {};
for (const [region, groups] of Object.entries(areas)) {
  for (const [group, ids] of Object.entries(groups)) {
    for (const id of ids.split(" ")) {
      foodAreas[id] = region;
      subareas[id] = group;
    }
  }
}

export function inArea(id, region, group) {
  return (!region || foodAreas[id] === region) && (!group || subareas[id] === group);
}

export function AreaFilter({region, group, change}) {
  return <div className="area-filter">
    <div role="group" aria-label="Miền">
      {["", ...regions].map(name=><button key={name} aria-pressed={name===region}
        onClick={()=>change(name,"")}>{name || "Tất cả"}</button>)}
    </div>
    {region && <div role="group" aria-label={"Khu vực "+region}>
      {["", ...Object.keys(areas[region])].map(name=><button key={name} aria-pressed={name===group}
        onClick={()=>change(region,name)}>{name || "Toàn "+region.replace("Miền","miền")}</button>)}
    </div>}
  </div>;
}
