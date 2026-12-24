// One set of dimensions for the physics, the pictures and the page. Metres.
// A half the width of the tank, H the depth of water, RIM glass above the water, GT its thickness, BASE the plinth,
// HC and HW the hall's height and half width, AP half the width of the opening in its roof.
export const DIM = { A: 50, H: 80, RIM: 18, GT: 1.0, BASE: 3, HC: 250, HW: 520, AP: 63 };
// Where the seals' raft floats, x and z: over the open deep, in the half of the tank the reef leaves free.
export const RAFT = [20, -3];
// Where a grown one starts: in open water beside it.
export const START = [12, -22, 10];
export const SC = DIM.A / 10;                 // how many times wider than the first tank, which was 20 m
