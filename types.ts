
export enum FoodType {
  VEG_MEAL = 'Vegetarian Meal',
  NON_VEG_MEAL = 'Non-Vegetarian Meal',
  DAIRY = 'Dairy Products',
  PRODUCE = 'Fresh Produce',
  BAKERY = 'Bakery Items'
}

export enum UserRole {
  DONOR = 'Donor',
  RECEIVER = 'Receiver',
  LOGISTICS = 'Logistics',
  VOLUNTEER = 'Volunteer',
  ADMIN = 'Admin'
}

export enum Status {
  PENDING = 'Pending',
  MATCHED = 'Matched',
  IN_TRANSIT = 'In Transit',
  DELIVERED = 'Delivered',
  EXPIRED = 'Expired'
}

export interface Location {
  lat: number;
  lng: number;
  address: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organization?: string;
  lastLogin?: Date;
}

export interface DonorPost {
  id: string;
  donorName: string;
  foodType: FoodType;
  quantity: number;
  expiryTime: Date;
  location: Location;
  status: Status;
  createdAt: Date;
  spoilageRisk: number;
}

export interface ReceiverRequest {
  id: string;
  receiverName: string;
  needType: FoodType;
  peopleCount: number;
  urgency: number;
  location: Location;
  status: Status;
  createdAt: Date;
}

export interface Delivery {
  id: string;
  donorId: string;
  receiverId: string;
  status: Status;
  eta: string;
  progress: number; // 0 to 100
  driverName?: string;
  vehicleNumber?: string;
  driverRating?: number;
  otp?: string;
  phone?: string;
}
