// Links between the 360° spots of one room. spots: [{ url, label, links: [{ to, yaw, pitch }] }]
// A spot without hand-placed arrows gets automatic ones: next spot in front, previous one behind.
export function linksOf(spots, i) {
  const own = (spots[i].links || []).filter((l) => spots[l.to] && l.to !== i);
  const links = [...own];
  const add = (to, yaw) => {
    if (spots[to] && !links.some((l) => l.to === to)) links.push({ to, yaw, pitch: -18 });
  };
  if (!own.length) { add(i + 1, 180); add(i - 1, 0); }
  spots.forEach((s, j) => { // never a one-way door
    const l = (s.links || []).find((x) => x.to === i);
    if (l && j !== i) add(j, l.yaw + 180);
  });
  return links.map((l) => ({ ...l, label: spots[l.to].label }));
}

// The arguments for viewer.walk() when going from spot `from` along `link`.
export function stepTo(spots, from, link) {
  const links = linksOf(spots, link.to);
  return { url: spots[link.to].url, link, links, back: links.find((l) => l.to === from) };
}
