(() => {
  'use strict';

  // Coordinates share the canvas pixel grid. A jump from the ground rises
  // about 48 pixels and moves 40 pixels horizontally before landing.
  const floor = 144;
  const block = (x, y, w, h, kind = 'brick') => ({ x, y, w, h, kind });
  const pipe = (x, w, h) => block(x, floor - h, w, h, 'pipe');
  const coin = (x, y) => ({ x, y });

  window.GymLevels = [
    {
      id: 'meadow', name: '晴空草原', theme: 'meadow',
      width: 464, spawnX: 32, flagX: 434,
      // A free first jump, a low step, then a taller pipe. The long stretches
      // of open ground give the player time to return to a standing pose.
      coins: [coin(82, 102), coin(211, 91), coin(331, 91)],
      obstacles: [
        block(-8, 128, 16, 16), block(115, 78, 48, 16, 'row'),
        block(198, 128, 48, 16), block(267, 68, 16, 16, 'bonus'),
        pipe(323, 24, 27), block(456, 128, 16, 16)
      ]
    },
    {
      id: 'grove', name: '蘑菇森林', theme: 'grove',
      width: 512, spawnX: 28, flagX: 482,
      // The floating row has a continuous lower lane. Overshooting its coin
      // leaves an open approach from the far side for the return trip.
      coins: [coin(108, 91), coin(208, 85), coin(324, 97), coin(416, 85)],
      obstacles: [
        block(-8, 128, 16, 16), block(52, 72, 16, 16, 'bonus'),
        pipe(100, 24, 22), block(183, 102, 64, 16, 'row'),
        block(305, 128, 48, 16), pipe(404, 26, 32),
        block(504, 128, 16, 16)
      ]
    },
    {
      id: 'cavern', name: '水晶礦洞', theme: 'cavern',
      width: 576, spawnX: 28, flagX: 548,
      // Run through the first tunnel, then leap onto the long gallery and
      // jump again from its roof to collect the high crystal-cavern coin.
      coins: [coin(81, 100), coin(150, 132), coin(277, 54), coin(369, 99), coin(470, 86)],
      obstacles: [
        block(-8, 128, 16, 16), block(120, 96, 48, 16, 'brick'),
        block(204, 104, 112, 16, 'row'), block(352, 128, 48, 16),
        block(388, 66, 16, 16, 'bonus'), pipe(455, 26, 34),
        block(568, 128, 16, 16)
      ]
    },
    {
      id: 'citadel', name: '星夜城堡', theme: 'citadel',
      width: 656, spawnX: 28, flagX: 626,
      // A broad lower battlement supports a second jump to the high parapet.
      // Descending steps also provide a way back up from the opposite side.
      coins: [
        coin(70, 101), coin(149, 111), coin(242, 71),
        coin(358, 90), coin(454, 90), coin(545, 85)
      ],
      obstacles: [
        block(-8, 128, 16, 16), block(90, 68, 16, 16, 'bonus'),
        block(137, 128, 80, 16), block(217, 96, 64, 48),
        block(281, 112, 32, 32), block(313, 128, 32, 16),
        pipe(449, 24, 32), block(530, 110, 48, 16, 'row'),
        block(648, 128, 16, 16)
      ]
    }
  ];
})();
