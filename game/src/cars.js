// cars.js — the five garage cars of APEX GP.
// Each car trades top speed against acceleration, grip and drift so the
// choice changes how a track feels. Silhouettes are drawn per car in render.js.
(function () {
  'use strict';

  // Handling numbers are in world units: speed px/s, accel px/s^2.
  // topSpeed 620-780 px/s reads as roughly 190-245 km/h on the HUD.
  const CARS = [
    {
      id: 'comet',
      name: 'Comet GT',
      desc: 'Balanced all-rounder. Forgiving, quick everywhere, master of none.',
      color: '#e63946',
      accent: '#ffb703',
      topSpeed: 700,
      accel: 430,
      brake: 760,
      grip: 0.86,
      drift: 0.45,
      body: 'coupe',
      price: 'FREE',
    },
    {
      id: 'falcon',
      name: 'Falcon S',
      desc: 'Featherweight rocket. Blistering acceleration, nervous at the limit.',
      color: '#2a9d8f',
      accent: '#e9c46a',
      topSpeed: 665,
      accel: 560,
      brake: 820,
      grip: 0.78,
      drift: 0.62,
      body: 'openwheel',
      price: 'FREE',
    },
    {
      id: 'titan',
      name: 'Titan XR',
      desc: 'Muscle barge with the highest top speed. Needs a long straight.',
      color: '#4361ee',
      accent: '#ffffff',
      topSpeed: 780,
      accel: 360,
      brake: 680,
      grip: 0.92,
      drift: 0.28,
      body: 'muscle',
      price: 'FREE',
    },
    {
      id: 'viper',
      name: 'Viper Drift',
      desc: 'Built to slide. Holds huge drift angles and keeps its speed sideways.',
      color: '#f72585',
      accent: '#4cc9f0',
      topSpeed: 640,
      accel: 460,
      brake: 740,
      grip: 0.66,
      drift: 0.95,
      body: 'drift',
      price: 'FREE',
    },
    {
      id: 'atlas',
      name: 'Atlas Rally',
      desc: 'Rally-bred grip monster. Slow on paper, glued to the road in corners.',
      color: '#ff9e00',
      accent: '#283618',
      topSpeed: 620,
      accel: 480,
      brake: 800,
      grip: 0.98,
      drift: 0.35,
      body: 'rally',
      price: 'FREE',
    },
  ];

  function carById(id) {
    for (const c of CARS) if (c.id === id) return c;
    return CARS[0];
  }

  // km/h readout for a speed in px/s (tuned so top speed feels like 200+).
  function speedKmh(speedPx) {
    return Math.round(speedPx * 0.315);
  }

  window.APEX_CARS = { CARS, carById, speedKmh };
})();
