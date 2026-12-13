import type { CraftingMaterial, ItemDef } from '../types/game'

export const CRAFTING_MATERIALS: readonly CraftingMaterial[] = [
	{ id: 'flower', name: '꽃', category: '재료', englishName: 'Flower', materialCategory: 'nature' },
	{ id: 'leaf', name: '잎', category: '재료', englishName: 'Leaf', materialCategory: 'nature' },
	{ id: 'soil', name: '흙', category: '재료', englishName: 'Soil', materialCategory: 'nature' },
	{ id: 'water', name: '물', category: '재료', englishName: 'Water', materialCategory: 'element' },
	{ id: 'fire', name: '불', category: '재료', englishName: 'Fire', materialCategory: 'element' },
	{ id: 'wind', name: '바람', category: '재료', englishName: 'Wind', materialCategory: 'element' },
	{ id: 'star', name: '별', category: '재료', englishName: 'Star', materialCategory: 'sky' },
	{ id: 'moon', name: '달', category: '재료', englishName: 'Moon', materialCategory: 'sky' },
	{ id: 'light', name: '태양', category: '재료', englishName: 'Sun', materialCategory: 'sky' },
	{ id: 'magic', name: '마법', category: '재료', englishName: 'Magic', materialCategory: 'mystic' },
	{ id: 'ether', name: '에테르', category: '재료', englishName: 'Aether', materialCategory: 'mystic' },
	{ id: 'gem', name: '보석', category: '재료', englishName: 'Gem', materialCategory: 'mystic' },
] as const

export const ETC_ITEMS: readonly ItemDef[] = [
	{ id: 'star_footprint', name: '별의 발자국', category: '기타', icon: 'assets/item/it/it_star.png' },
	{ id: 'star_footprint_bright', name: '밝게 빛나는 별의 발자국', category: '기타', icon: 'assets/item/it/it_star.png' },
	{ id: 'star_footprint_old', name: '오래된 별의 발자국', category: '기타', icon: 'assets/item/it/it_star.png' },
	{ id: 'star_footprint_deep', name: '깊게 패인 별의 발자국', category: '기타', icon: 'assets/item/it/it_star.png' },
	{ id: 'forest_trace', name: '숲의 잔향', category: '기타', icon: 'assets/item/it/it_forestmap.png' },
	{ id: 'wind_trace', name: '바람의 메아리', category: '기타', icon: 'assets/item/it/it_windmap.png' },
	{ id: 'lake_trace', name: '설원의 기억', category: '기타', icon: 'assets/item/it/it_lakemap.png' },
	{ id: 'ruins_trace', name: '화염의 잔재', category: '기타', icon: 'assets/item/it/it_ruinsmap.png' },
	{ id: 'final_trace', name: '어둠의 흔적', category: '기타', icon: 'assets/item/it/it_finalmap.png' },
] as const

export const ITEMS: readonly ItemDef[] = [...CRAFTING_MATERIALS, ...ETC_ITEMS] as const

export const MATERIAL_ITEM_IDS = CRAFTING_MATERIALS.map((it) => it.id)
export const ETC_ITEM_IDS = ETC_ITEMS.map((it) => it.id)

export const TRACE_ITEM_BY_STAGE = {
	1: 'forest_trace',
	2: 'wind_trace',
	3: 'lake_trace',
	4: 'ruins_trace',
	5: 'final_trace',
} as const
