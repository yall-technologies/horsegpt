// Sample answers of the barn sensor functions for the dev stand-in.
export function rpcSensors(name) {
  if (name === "sensor_add") return "sample-sensor-key-00000000";
  if (name === "sensor_set") return null;
  return name === "sensor_report" ? { kept: 1 } : undefined;
}
