export type LoginTotals = {
  activeUsers: number;
  loginUsers: number;
  logins: number;
  registrations: number;
  devices: number;
  multiDeviceUsers: number;
};

type DeviceGroup = { label: string; devices: number };

export type LoginReport = {
  totals: LoginTotals;
  daily: (LoginTotals & { day: string })[];
  deviceTypes: DeviceGroup[];
  systems: DeviceGroup[];
  browsers: DeviceGroup[];
};
