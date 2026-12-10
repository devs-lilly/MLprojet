// FORMAT ILLUSTRATION ONLY. Not compiled or run against hardware as part of this project.
//
// Prints one line per sample: "accel1,accel2,accel3,mic,temp". stream_to_app.py --source serial reads this,
// applies --scale/--offset to reach m/s^2, m/s^2, m/s^2, V and degrees C, and streams it to the app.
//
// IMPORTANT: the models need 5 synchronized channels at 42,000 samples/s each. A classic Uno reads roughly
// 10,000 samples/s in total, so this loop is orders of magnitude too slow and will be flagged by the bridge.
// A real setup needs a faster board or external ADCs with simultaneous sampling, plus sensors comparable to the
// dataset's (accelerometers, microphone, thermocouple). Otherwise the models must be retrained on your data.
const int PINS[5] = {A0, A1, A2, A3, A4};

void setup() {
  Serial.begin(2000000);
}

void loop() {
  for (int i = 0; i < 5; i++) {
    Serial.print(analogRead(PINS[i]));
    Serial.print(i < 4 ? ',' : '\n');
  }
}
