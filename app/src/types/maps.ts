/** The two images BMRCL publishes for passengers. */
export type MapFamily = 'schematic' | 'phase';

export interface MapAsset {
  family: MapFamily;
  title: string;
  content_type: string;
  source_url: string;
}

export interface MapAssetByFormatResponse {
  family: MapFamily;
  image: MapAsset | null;
}
