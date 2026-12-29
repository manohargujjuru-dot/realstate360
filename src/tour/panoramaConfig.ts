// Panorama tour configuration, strictly separated by apartment type (2BHK vs future 3BHK).
// Hotspot connectivity is derived directly from the approved floor plans in ./floorPlans.ts.

export interface PanoramaHotspot {
  targetRoomId: string;
  label: string;
  /** Azimuth angle in radians (0 = center of equirectangular image, + = right, - = left) */
  yaw: number;
  /** Elevation angle in radians (0 = horizon, - = slightly down toward floor/threshold) */
  pitch: number;
}

export interface PanoramaRoom {
  id: string;
  /** Matches RoomSpec.id in tour/floorPlans.ts */
  planRoomId: string;
  name: string;
  number: number;
  src: string;
  expectedAspect: number;
  /** Flagged when source asset is not 2:1 equirectangular */
  aspectFlag?: string;
  initialYaw: number;
  initialPitch: number;
  /** Compass offset in degrees on the 2D floor plan (0 = North/Up, 90 = East, 180 = South, 270 = West) */
  compassOffsetDeg: number;
  hotspots: PanoramaHotspot[];
}

export interface FallbackRoomLink {
  planRoomId: string;
  name: string;
  targetRoomId: string;
  note: string;
}

export interface ApartmentPanoramaConfig {
  apartmentType: "2BHK" | "3BHK";
  assetBase: string;
  rooms: PanoramaRoom[];
  fallbackRooms?: FallbackRoomLink[];
}

export const PANORAMA_2BHK: ApartmentPanoramaConfig = {
  apartmentType: "2BHK",
  assetBase: "./assets/panoramas/2bhk",
  fallbackRooms: [
    {
      planRoomId: "entrance-foyer",
      name: "Entrance Foyer",
      targetRoomId: "dining",
      note: "No dedicated Entrance Foyer panorama asset was supplied; showing nearest connected Dining/Living view.",
    },
  ],
  rooms: [
    {
      id: "living",
      planRoomId: "living-room",
      name: "Living Room",
      number: 1,
      src: "./assets/panoramas/2bhk/2bhk_living_360.webp",
      expectedAspect: 1493 / 640,
      aspectFlag:
        "Source asset is 1493×640 (2.33:1) rather than 2:1 equirectangular; flagged for regeneration and displayed at native vertical aspect ratio.",
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "balcony", label: "Balcony", yaw: 0.0, pitch: -0.05 },
        { targetRoomId: "dining", label: "Dining Area", yaw: 2.14, pitch: -0.06 },
        { targetRoomId: "master-bedroom", label: "Master Bedroom", yaw: -2.07, pitch: -0.06 },
      ],
    },
    {
      id: "dining",
      planRoomId: "dining-area",
      name: "Dining Area",
      number: 2,
      src: "./assets/panoramas/2bhk/2bhk_dining_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "living", label: "Living Room", yaw: 0.0, pitch: -0.05 },
        { targetRoomId: "common-bathroom", label: "Common Bathroom", yaw: 0.97, pitch: -0.06 },
        { targetRoomId: "kitchen", label: "Kitchen", yaw: 1.41, pitch: -0.06 },
        { targetRoomId: "bedroom-2", label: "Second Bedroom", yaw: -1.95, pitch: -0.06 },
      ],
    },
    {
      id: "kitchen",
      planRoomId: "kitchen",
      name: "Kitchen",
      number: 3,
      src: "./assets/panoramas/2bhk/2bhk_kitchen_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 90,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: -2.51, pitch: -0.05 },
      ],
    },
    {
      id: "master-bedroom",
      planRoomId: "master-bedroom",
      name: "Master Bedroom",
      number: 4,
      src: "./assets/panoramas/2bhk/2bhk_master_bedroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "master-bathroom", label: "Master Bathroom", yaw: 2.32, pitch: -0.06 },
        { targetRoomId: "living", label: "Living Room", yaw: -2.35, pitch: -0.06 },
      ],
    },
    {
      id: "master-bathroom",
      planRoomId: "master-bathroom",
      name: "Master Bathroom",
      number: 5,
      src: "./assets/panoramas/2bhk/2bhk_master_bathroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 270,
      hotspots: [
        { targetRoomId: "master-bedroom", label: "Master Bedroom", yaw: 2.8, pitch: -0.06 },
      ],
    },
    {
      id: "bedroom-2",
      planRoomId: "second-bedroom",
      name: "Second Bedroom",
      number: 6,
      src: "./assets/panoramas/2bhk/2bhk_bedroom_2_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 270,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: 1.76, pitch: -0.06 },
      ],
    },
    {
      id: "common-bathroom",
      planRoomId: "common-bathroom",
      name: "Common Bathroom",
      number: 7,
      src: "./assets/panoramas/2bhk/2bhk_common_bathroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 252,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: 0.31, pitch: -0.06 },
      ],
    },
    {
      id: "balcony",
      planRoomId: "balcony",
      name: "Balcony",
      number: 8,
      src: "./assets/panoramas/2bhk/2bhk_balcony_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "living", label: "Living Room", yaw: -2.64, pitch: -0.06 },
      ],
    },
  ],
};

export const PANORAMA_3BHK: ApartmentPanoramaConfig = {
  apartmentType: "3BHK",
  assetBase: "./assets/panoramas/3bhk",
  rooms: [
    {
      id: "living",
      planRoomId: "living-room",
      name: "Spacious Living Room",
      number: 1,
      src: "./assets/panoramas/3bhk/3bhk_living_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "balcony", label: "Balcony", yaw: 0.0, pitch: -0.05 },
        { targetRoomId: "master-bedroom", label: "Master Bedroom", yaw: -1.95, pitch: -0.06 },
        { targetRoomId: "dining", label: "Dining Area", yaw: -2.86, pitch: -0.06 },
        { targetRoomId: "bedroom-3", label: "Third Bedroom", yaw: 1.95, pitch: -0.06 },
      ],
    },
    {
      id: "dining",
      planRoomId: "dining-area",
      name: "Separate Dining Area",
      number: 2,
      src: "./assets/panoramas/3bhk/3bhk_dining_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "living", label: "Living Room", yaw: 0.0, pitch: -0.05 },
        { targetRoomId: "bedroom-2", label: "Second Bedroom", yaw: -1.48, pitch: -0.06 },
        { targetRoomId: "kitchen", label: "Kitchen", yaw: 1.67, pitch: -0.06 },
        { targetRoomId: "common-bathroom", label: "Additional Bathroom", yaw: 2.8, pitch: -0.06 },
      ],
    },
    {
      id: "kitchen",
      planRoomId: "kitchen",
      name: "Kitchen",
      number: 3,
      src: "./assets/panoramas/3bhk/3bhk_kitchen_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 180,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: -2.86, pitch: -0.06 },
      ],
    },
    {
      id: "master-bedroom",
      planRoomId: "master-bedroom",
      name: "Master Bedroom",
      number: 4,
      src: "./assets/panoramas/3bhk/3bhk_master_bedroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "master-bathroom", label: "Master Bathroom", yaw: 0.85, pitch: -0.06 },
        { targetRoomId: "living", label: "Living Room", yaw: 2.36, pitch: -0.06 },
      ],
    },
    {
      id: "master-bathroom",
      planRoomId: "master-bathroom",
      name: "Master Bathroom",
      number: 5,
      src: "./assets/panoramas/3bhk/3bhk_master_bathroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 270,
      hotspots: [
        { targetRoomId: "master-bedroom", label: "Master Bedroom", yaw: 2.8, pitch: -0.06 },
      ],
    },
    {
      id: "bedroom-2",
      planRoomId: "second-bedroom",
      name: "Second Bedroom",
      number: 6,
      src: "./assets/panoramas/3bhk/3bhk_bedroom_2_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 270,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: 2.32, pitch: -0.06 },
      ],
    },
    {
      id: "bedroom-3",
      planRoomId: "third-bedroom",
      name: "Third Bedroom",
      number: 7,
      src: "./assets/panoramas/3bhk/3bhk_bedroom_3_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "living", label: "Living Room", yaw: 1.88, pitch: -0.06 },
      ],
    },
    {
      id: "common-bathroom",
      planRoomId: "common-bathroom",
      name: "Additional Bathroom",
      number: 8,
      src: "./assets/panoramas/3bhk/3bhk_common_bathroom_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 90,
      hotspots: [
        { targetRoomId: "dining", label: "Dining Area", yaw: -2.98, pitch: -0.06 },
      ],
    },
    {
      id: "balcony",
      planRoomId: "balcony",
      name: "Balcony",
      number: 9,
      src: "./assets/panoramas/3bhk/3bhk_balcony_360.webp",
      expectedAspect: 2,
      initialYaw: 0,
      initialPitch: 0,
      compassOffsetDeg: 0,
      hotspots: [
        { targetRoomId: "living", label: "Living Room", yaw: -2.64, pitch: -0.06 },
      ],
    },
  ],
};

export function getPanoramaConfig(beds: number): ApartmentPanoramaConfig | null {
  if (beds === 2) return PANORAMA_2BHK;
  if (beds === 3) return PANORAMA_3BHK;
  return null;
}
