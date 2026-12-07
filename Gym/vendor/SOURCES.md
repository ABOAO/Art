# Local pose recognition

TensorFlow.js 4.22.0 and Google's MoveNet SinglePose Lightning v4 run in the browser. The game loads these files on camera activation.

- `tf.min.js` is the unmodified [TensorFlow.js 4.22.0 browser distribution](https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js).
- `movenet/` contains the published TensorFlow.js graph and both weight shards from [Google's MoveNet model on Kaggle](https://www.kaggle.com/models/google/movenet/tfJs/singlepose-lightning/4).

Both are distributed under the [Apache License, Version 2.0](LICENSE.txt).
