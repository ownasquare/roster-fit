/**
 * @typedef {object} AvailabilityWindow
 * @property {number} start
 * @property {number} end
 *
 * @typedef {object} Shift
 * @property {string} id
 * @property {string} name
 * @property {number} start
 * @property {number} end
 * @property {number} capacity
 * @property {number} [order]
 *
 * @typedef {object} Volunteer
 * @property {string} id
 * @property {string} name
 * @property {AvailabilityWindow[]} windows
 * @property {number} limit
 * @property {number} [order]
 *
 * @typedef {object} FlowEdge
 * @property {number} to
 * @property {number} capacity
 * @property {number} cost
 * @property {number} reverse
 * @property {number} flow
 *
 * @typedef {object} ParentStep
 * @property {number} from
 * @property {number} edgeIndex
 *
 * @typedef {object} QueueEntry
 * @property {number} distance
 * @property {number} node
 */

/**
 * Availability is temporal containment: one window must cover the whole shift.
 * Adjacent windows are deliberately not merged.
 *
 * @param {Volunteer} volunteer
 * @param {Shift} shift
 */
function isEligible(volunteer, shift) {
  return volunteer.windows.some((window) => window.start <= shift.start && window.end >= shift.end);
}

/**
 * @param {FlowEdge[][]} graph
 * @param {number} from
 * @param {number} to
 * @param {number} capacity
 * @param {number} cost
 */
function addEdge(graph, from, to, capacity, cost) {
  const forward = {
    to,
    capacity,
    cost,
    reverse: graph[to].length,
    flow: 0,
  };
  const reverse = {
    to: from,
    capacity: 0,
    cost: -cost,
    reverse: graph[from].length,
    flow: 0,
  };
  graph[from].push(forward);
  graph[to].push(reverse);
}

/**
 * @param {QueueEntry} left
 * @param {QueueEntry} right
 */
function comesBefore(left, right) {
  return (
    left.distance < right.distance || (left.distance === right.distance && left.node < right.node)
  );
}

/**
 * @param {QueueEntry[]} heap
 * @param {QueueEntry} value
 */
function heapPush(heap, value) {
  heap.push(value);
  let index = heap.length - 1;

  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (!comesBefore(value, heap[parent])) break;
    heap[index] = heap[parent];
    index = parent;
  }
  heap[index] = value;
}

/**
 * @param {QueueEntry[]} heap
 * @returns {QueueEntry | undefined}
 */
function heapPop(heap) {
  const first = heap[0];
  const last = heap.pop();
  if (heap.length === 0 || last === undefined) return first;

  let index = 0;
  while (true) {
    const left = index * 2 + 1;
    const right = left + 1;
    if (left >= heap.length) break;

    let child = left;
    if (right < heap.length && comesBefore(heap[right], heap[left])) {
      child = right;
    }
    if (!comesBefore(heap[child], last)) break;
    heap[index] = heap[child];
    index = child;
  }
  heap[index] = last;
  return first;
}

/**
 * Adds one unit along the least-cost residual source-to-sink path.
 *
 * Forward costs start non-negative. Potentials keep every reachable residual
 * edge non-negative after reverse edges appear, so Dijkstra remains correct.
 * Nodes and adjacency lists are built in source order, and equal distances do
 * not replace an earlier parent. That supplies the deterministic tie-break
 * without making identity, names, or merit part of the fairness cost.
 *
 * @param {FlowEdge[][]} graph
 * @param {number} source
 * @param {number} sink
 * @param {number[]} potentials
 */
function augmentLeastCostPath(graph, source, sink, potentials) {
  const distances = Array(graph.length).fill(Number.POSITIVE_INFINITY);
  /** @type {(ParentStep | null)[]} */
  const parents = Array(graph.length).fill(null);
  /** @type {QueueEntry[]} */
  const heap = [];

  distances[source] = 0;
  heapPush(heap, { distance: 0, node: source });

  while (heap.length > 0) {
    const current = heapPop(heap);
    if (current === undefined) break;
    if (current.distance !== distances[current.node]) continue;

    const edges = graph[current.node];
    for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex += 1) {
      const edge = edges[edgeIndex];
      if (edge.flow >= edge.capacity) continue;

      const reducedCost = edge.cost + potentials[current.node] - potentials[edge.to];
      const nextDistance = current.distance + reducedCost;
      if (nextDistance >= distances[edge.to]) continue;

      distances[edge.to] = nextDistance;
      parents[edge.to] = { from: current.node, edgeIndex };
      heapPush(heap, { distance: nextDistance, node: edge.to });
    }
  }

  if (parents[sink] === null) return false;

  for (let node = 0; node < graph.length; node += 1) {
    if (Number.isFinite(distances[node])) {
      potentials[node] += distances[node];
    }
  }

  for (let node = sink; node !== source; ) {
    const step = parents[node];
    if (step === null) {
      throw new Error("The residual path ended before reaching its source.");
    }
    const edge = graph[step.from][step.edgeIndex];
    edge.flow += 1;
    graph[node][edge.reverse].flow -= 1;
    node = step.from;
  }

  return true;
}

/**
 * Builds a maximum-coverage proposed roster.
 *
 * The solver first augments until no assignment path remains, which fixes the
 * maximum possible filled-seat count. Among flows of that size, the marginal
 * costs 0, 1, 2, ... minimize sum(k * (k - 1) / 2) over volunteer assignment
 * counts. For a fixed number of filled seats this is equivalent to minimizing
 * a convex sum of squared counts, so avoidable count concentration is reduced.
 * No name, identity, or merit attribute enters that objective.
 *
 * A volunteer-to-shift edge has capacity one. This both honors shift capacity
 * and prevents one volunteer from occupying multiple seats in the same shift.
 *
 * @param {{shifts: Shift[], volunteers: Volunteer[]}} input
 */
export function buildFairRoster({ shifts, volunteers }) {
  const totalSeats = shifts.reduce((sum, shift) => sum + shift.capacity, 0);
  const source = 0;
  const volunteerStart = 1;
  const shiftStart = volunteerStart + volunteers.length;
  const sink = shiftStart + shifts.length;
  /** @type {FlowEdge[][]} */
  const graph = Array.from({ length: sink + 1 }, () => []);

  const eligibility = volunteers.map((volunteer) =>
    shifts.map((shift) => isEligible(volunteer, shift)),
  );

  volunteers.forEach((volunteer, volunteerIndex) => {
    const volunteerNode = volunteerStart + volunteerIndex;
    const eligibleShiftCount = eligibility[volunteerIndex].filter(Boolean).length;
    const usableLimit = Math.min(volunteer.limit, eligibleShiftCount, totalSeats);

    // Parallel unit edges model the convex marginal cost of the 1st, 2nd, ...
    // assignment without expanding every volunteer into a separate slot node.
    for (let assignmentIndex = 0; assignmentIndex < usableLimit; assignmentIndex += 1) {
      addEdge(graph, source, volunteerNode, 1, assignmentIndex);
    }

    shifts.forEach((_, shiftIndex) => {
      if (eligibility[volunteerIndex][shiftIndex]) {
        addEdge(graph, volunteerNode, shiftStart + shiftIndex, 1, 0);
      }
    });
  });

  shifts.forEach((shift, shiftIndex) => {
    addEdge(graph, shiftStart + shiftIndex, sink, shift.capacity, 0);
  });

  const potentials = Array(graph.length).fill(0);
  while (augmentLeastCostPath(graph, source, sink, potentials)) {
    // Each source edge is unit capacity, so every pass fills exactly one seat.
  }

  /** @type {Map<string, string[]>} */
  const assignments = new Map(shifts.map((shift) => [shift.id, /** @type {string[]} */ ([])]));
  /** @type {Map<string, number>} */
  const assignmentCounts = new Map(volunteers.map((volunteer) => [volunteer.id, 0]));

  volunteers.forEach((volunteer, volunteerIndex) => {
    const volunteerNode = volunteerStart + volunteerIndex;
    for (const edge of graph[volunteerNode]) {
      const shiftIndex = edge.to - shiftStart;
      if (shiftIndex >= 0 && shiftIndex < shifts.length && edge.capacity === 1 && edge.flow === 1) {
        assignments.get(shifts[shiftIndex].id)?.push(volunteer.id);
        assignmentCounts.set(volunteer.id, (assignmentCounts.get(volunteer.id) ?? 0) + 1);
      }
    }
  });

  const volunteerSourceOrder = new Map(volunteers.map((volunteer, index) => [volunteer.id, index]));
  for (const volunteerIds of assignments.values()) {
    volunteerIds.sort(
      (left, right) =>
        (volunteerSourceOrder.get(left) ?? Number.POSITIVE_INFINITY) -
        (volunteerSourceOrder.get(right) ?? Number.POSITIVE_INFINITY),
    );
  }

  const filledSeats = [...assignments.values()].reduce(
    (sum, volunteerIds) => sum + volunteerIds.length,
    0,
  );
  const openSeatsByShift = new Map(
    shifts.map((shift) => [shift.id, shift.capacity - (assignments.get(shift.id)?.length ?? 0)]),
  );

  return {
    assignments,
    assignmentCounts,
    totalSeats,
    filledSeats,
    openSeats: totalSeats - filledSeats,
    openSeatsByShift,
  };
}
