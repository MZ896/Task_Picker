const STORAGE_KEY = "clawQuestTasks";
const STREAK_STORAGE_KEY = "clawQuestStreak";
const colors = ["#ff4fc4", "#3ef7ff", "#ffe45c", "#55ff9a", "#ff9f43", "#9c7bff"];
const CLAW_SKINS = [
  { id: "classic", name: "Classic", days: 0 },
  { id: "neon", name: "Neon", days: 3 },
  { id: "gold", name: "Gold", days: 5 },
  { id: "candy", name: "Candy", days: 7 },
  { id: "galaxy", name: "Galaxy", days: 14 }
];
const BALL_SIZE = 62;
const BALL_RADIUS = BALL_SIZE / 2;
const BALL_VISUAL_MARGIN = 16;
const BALL_PHYSICS_VERSION = 5;
const PHYSICS = {
  gravity: 0.46,
  wallBounce: 0.42,
  floorBounce: 0.18,
  rollingFriction: 0.9,
  airDrag: 0.99,
  collisionBounce: 0.28,
  collisionGap: 1.5,
  maxHorizontalSpeed: 7,
  maxVerticalSpeed: 12,
  sleepThreshold: 1.5,
  sleepFrames: 8,
  sleepTimeoutFrames: 240,
  timeoutSleepSpeed: 3,
  wakeThreshold: 2.5,
  iterations: 8
};

const state = {
  tasks: [],
  clawX: 50,
  busy: false,
  lastPickedId: null,
  carryingId: null,
  physicsFrame: null,
  streak: {
    count: 0,
    lastUseDate: null,
    unlockedSkins: ["classic"],
    selectedSkin: "classic"
  }
};

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const prizePit = document.querySelector("#prize-pit");
const clawRig = document.querySelector("#claw-rig");
const claw = document.querySelector("#claw");
const playfield = document.querySelector("#playfield");
const pickedCard = document.querySelector("#picked-card");
const taskCount = document.querySelector("#task-count");
const lastPrize = document.querySelector("#last-prize");
const screenFlash = document.querySelector("#screen-flash");
const chuteTarget = document.querySelector("#chute-target");
const chuteReveal = document.querySelector("#chute-reveal");
const streakCount = document.querySelector("#streak-count");
const nextReward = document.querySelector("#next-reward");
const skinGrid = document.querySelector("#skin-grid");

function loadTasks() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    state.tasks = [
      createTask("Clean your desk for 5 minutes"),
      createTask("Reply to one message"),
      createTask("Drink a glass of water")
    ];
    return;
  }

  try {
    state.tasks = JSON.parse(saved);
  } catch {
    state.tasks = [];
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}

function loadStreak() {
  try {
    const saved = JSON.parse(localStorage.getItem(STREAK_STORAGE_KEY));
    if (saved && typeof saved === "object") {
      state.streak.count = Number.isFinite(saved.count) ? Math.max(0, saved.count) : 0;
      state.streak.lastUseDate = typeof saved.lastUseDate === "string" ? saved.lastUseDate : null;
      state.streak.unlockedSkins = Array.isArray(saved.unlockedSkins)
        ? [...new Set(["classic", ...saved.unlockedSkins])]
        : ["classic"];
      state.streak.selectedSkin = state.streak.unlockedSkins.includes(saved.selectedSkin)
        ? saved.selectedSkin
        : "classic";
    }
  } catch {
    state.streak = {
      count: 0,
      lastUseDate: null,
      unlockedSkins: ["classic"],
      selectedSkin: "classic"
    };
  }

  refreshStreakForToday();
}

function saveStreak() {
  localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(state.streak));
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDateDifference(fromKey, toKey) {
  const [fromYear, fromMonth, fromDay] = fromKey.split("-").map(Number);
  const [toYear, toMonth, toDay] = toKey.split("-").map(Number);
  const fromTime = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const toTime = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((toTime - fromTime) / 86400000);
}

function refreshStreakForToday() {
  if (!state.streak.lastUseDate) return;
  const daysSinceUse = getDateDifference(state.streak.lastUseDate, getLocalDateKey());
  if (daysSinceUse > 1) {
    state.streak.count = 0;
    saveStreak();
  }
}

function recordDailyUse() {
  const today = getLocalDateKey();
  if (state.streak.lastUseDate === today) return;

  const difference = state.streak.lastUseDate
    ? getDateDifference(state.streak.lastUseDate, today)
    : null;
  state.streak.count = difference === 1 ? state.streak.count + 1 : 1;
  state.streak.lastUseDate = today;

  CLAW_SKINS.forEach(skin => {
    if (state.streak.count >= skin.days && !state.streak.unlockedSkins.includes(skin.id)) {
      state.streak.unlockedSkins.push(skin.id);
    }
  });

  saveStreak();
  renderStreak();
}

function createTask(text) {
  return {
    id: crypto.randomUUID(),
    text,
    done: false,
    picked: false,
    claimed: false,
    x: getRandomDropX(),
    y: getSafeSpawnY(),
    vx: (Math.random() - .5) * 7,
    vy: 0,
    rotation: Math.random() * 360,
    spin: 0,
    sleeping: false,
    restingFrames: 0,
    motionFrames: 0,
    physicsVersion: BALL_PHYSICS_VERSION,
    color: colors[Math.floor(Math.random() * colors.length)]
  };
}

function render() {
  const activeTasks = state.tasks.filter(task => !task.done && !task.claimed);
  taskCount.textContent = String(activeTasks.length);
  renderPrizes(activeTasks);
  renderTaskList();
  clawRig.style.setProperty("--x", state.clawX);
  renderStreak();
  startPrizePhysics();
}

function renderStreak() {
  if (!streakCount || !nextReward || !skinGrid) return;

  streakCount.textContent = `${state.streak.count} ${state.streak.count === 1 ? "day" : "days"}`;
  document.body.dataset.clawSkin = state.streak.selectedSkin;
  skinGrid.innerHTML = "";

  CLAW_SKINS.forEach(skin => {
    const unlocked = state.streak.unlockedSkins.includes(skin.id);
    const selected = state.streak.selectedSkin === skin.id;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `skin-option${selected ? " selected" : ""}${unlocked ? "" : " locked"}`;
    button.dataset.skin = skin.id;
    button.disabled = !unlocked;
    button.setAttribute("aria-pressed", String(selected));
    button.title = unlocked ? `Use ${skin.name} claw` : `Unlock at ${skin.days} streak days`;

    const preview = document.createElement("span");
    preview.className = "skin-preview";
    const name = document.createElement("strong");
    name.textContent = skin.name;
    const requirement = document.createElement("small");
    requirement.textContent = unlocked ? (selected ? "Equipped" : "Unlocked") : `${skin.days} days`;
    button.append(preview, name, requirement);

    if (unlocked) {
      button.addEventListener("click", () => selectClawSkin(skin.id));
    }
    skinGrid.appendChild(button);
  });

  const upcoming = CLAW_SKINS.find(skin => skin.days > state.streak.count);
  nextReward.textContent = upcoming ? `Next: ${upcoming.days} days` : "All unlocked";
}

function selectClawSkin(skinId) {
  if (!state.streak.unlockedSkins.includes(skinId)) return;
  state.streak.selectedSkin = skinId;
  saveStreak();
  renderStreak();
}

function renderPrizes(activeTasks) {
  prizePit.innerHTML = "";
  activeTasks.forEach((task, index) => {
    normalizeTaskPosition(task);
    const capsule = document.createElement("div");
    capsule.className = `capsule${task.picked ? " picked" : ""}`;
    capsule.dataset.id = task.id;
    capsule.style.left = `${task.x}px`;
    capsule.style.top = `${task.y}px`;
    capsule.style.setProperty("--capsule-color", task.color);
    capsule.style.setProperty("--rotation", `${task.rotation}deg`);
    capsule.textContent = "?";
    capsule.title = "Mystery task ball";
    capsule.style.zIndex = String(index + 1);
    prizePit.appendChild(capsule);
  });
}

function normalizeTaskPosition(task) {
  const bounds = getPrizeBounds();
  if (!bounds.width || !bounds.height) return;

  if (task.physicsVersion !== BALL_PHYSICS_VERSION) {
    resetTaskDrop(task, bounds);
    return;
  }

  task.x = Number.isFinite(task.x) ? task.x : getRandomDropX(bounds);
  task.x = Math.max(0, Math.min(bounds.width - BALL_SIZE, task.x));

  if (!Number.isFinite(task.y)) {
    task.y = getSafeSpawnY(bounds);
  }

  task.y = Math.max(BALL_VISUAL_MARGIN, Math.min(bounds.height - BALL_SIZE, task.y));

  if (!Number.isFinite(task.vx)) {
    task.vx = (Math.random() - .5) * 7;
  }

  if (!Number.isFinite(task.vy)) {
    task.vy = 0;
  }

  if (!Number.isFinite(task.rotation)) {
    task.rotation = Math.random() * 360;
  }

  task.spin = 0;

  if (typeof task.sleeping !== "boolean") {
    task.sleeping = false;
  }

  if (!Number.isFinite(task.restingFrames)) {
    task.restingFrames = 0;
  }

  if (!Number.isFinite(task.motionFrames)) {
    task.motionFrames = 0;
  }

  task.physicsVersion = BALL_PHYSICS_VERSION;
}

function resetTaskDrop(task, bounds = getPrizeBounds()) {
  task.x = getRandomDropX(bounds);
  task.y = getSafeSpawnY(bounds);
  task.vx = (Math.random() - .5) * 7;
  task.vy = 0;
  task.rotation = Math.random() * 360;
  task.spin = 0;
  task.sleeping = false;
  task.restingFrames = 0;
  task.motionFrames = 0;
  task.physicsVersion = BALL_PHYSICS_VERSION;
}

function getRandomDropX(bounds = getPrizeBounds()) {
  const width = bounds.width || prizePit.clientWidth || 620;
  return Math.random() * Math.max(1, width - BALL_SIZE);
}

function getSafeSpawnY(bounds = getPrizeBounds()) {
  const height = bounds.height || 230;
  const floorY = Math.max(0, height - BALL_SIZE);
  const safeTop = Math.min(floorY, BALL_VISUAL_MARGIN);
  const availableDrop = Math.max(0, floorY - safeTop);
  return safeTop + Math.random() * Math.min(34, availableDrop);
}

function getPrizeBounds() {
  const rect = prizePit.getBoundingClientRect();
  return {
    width: rect.width,
    height: rect.height
  };
}

function startPrizePhysics() {
  if (state.physicsFrame) return;
  state.physicsFrame = requestAnimationFrame(stepPrizePhysics);
}

function stepPrizePhysics() {
  state.physicsFrame = null;
  const activeTasks = state.tasks.filter(task => !task.done && !task.claimed && !task.picked);
  const bounds = getPrizeBounds();

  if (!activeTasks.length || !bounds.width || !bounds.height) return;

  let moving = false;
  activeTasks.forEach(task => normalizeTaskPosition(task));

  activeTasks.forEach(task => {
    if (task.sleeping) {
      if (isTaskSupported(task, activeTasks, bounds)) return;
      wakeTask(task);
    }

    task.motionFrames += 1;
    task.vy = Math.min(PHYSICS.maxVerticalSpeed, task.vy + PHYSICS.gravity);
    task.x += task.vx;
    task.y += task.vy;
    task.vx *= PHYSICS.airDrag;
    task.spin = 0;
    clampTaskVelocity(task);
    task.rotation = (task.rotation + task.vx * 1.45) % 360;

    if (task.x < 0) {
      task.x = 0;
      task.vx = Math.abs(task.vx) * PHYSICS.wallBounce;
    }

    if (task.x > bounds.width - BALL_SIZE) {
      task.x = bounds.width - BALL_SIZE;
      task.vx = -Math.abs(task.vx) * PHYSICS.wallBounce;
    }

    if (task.y > bounds.height - BALL_SIZE) {
      task.y = bounds.height - BALL_SIZE;
      task.vy = Math.abs(task.vy) > 1.2 ? -Math.abs(task.vy) * PHYSICS.floorBounce : 0;
      task.vx *= PHYSICS.rollingFriction;
    }
  });

  for (let i = 0; i < PHYSICS.iterations; i += 1) {
    resolvePrizeCollisions(activeTasks);
    activeTasks.forEach(task => {
      clampTaskToBounds(task, bounds);
      clampTaskVelocity(task);
    });
  }

  activeTasks.forEach(task => {
    updateTaskSleep(task, activeTasks, bounds);
    const capsule = prizePit.querySelector(`[data-id="${task.id}"]`);
    if (!capsule) return;
    capsule.style.left = `${task.x}px`;
    capsule.style.top = `${task.y}px`;
    capsule.style.setProperty("--rotation", `${task.rotation}deg`);

    if (!task.sleeping) {
      moving = true;
    }
  });

  if (moving) {
    state.physicsFrame = requestAnimationFrame(stepPrizePhysics);
  } else {
    saveTasks();
  }
}

function clampTaskToBounds(task, bounds) {
  task.x = Math.max(0, Math.min(bounds.width - BALL_SIZE, task.x));
  task.y = Math.max(BALL_VISUAL_MARGIN, Math.min(bounds.height - BALL_SIZE, task.y));
}

function clampTaskVelocity(task) {
  task.vx = Math.max(-PHYSICS.maxHorizontalSpeed, Math.min(PHYSICS.maxHorizontalSpeed, task.vx));
  task.vy = Math.max(-PHYSICS.maxVerticalSpeed, Math.min(PHYSICS.maxVerticalSpeed, task.vy));
  task.spin = 0;
}

function isTaskSupported(task, tasks, bounds) {
  if (task.y >= bounds.height - BALL_SIZE - 1) return true;

  const centerX = task.x + BALL_RADIUS;
  const centerY = task.y + BALL_RADIUS;
  return tasks.some(other => {
    if (other === task) return false;

    const distanceX = other.x + BALL_RADIUS - centerX;
    const distanceY = other.y + BALL_RADIUS - centerY;
    if (distanceY <= 0) return false;

    const distance = Math.hypot(distanceX, distanceY);
    return distance <= BALL_SIZE + PHYSICS.collisionGap + 2
      && distanceY / Math.max(distance, .001) > .42;
  });
}

function updateTaskSleep(task, tasks, bounds) {
  if (task.sleeping) return;

  const speed = Math.hypot(task.vx, task.vy);
  const supported = isTaskSupported(task, tasks, bounds);
  const timedOutAtLowSpeed = task.motionFrames >= PHYSICS.sleepTimeoutFrames
    && speed < PHYSICS.timeoutSleepSpeed;

  if (supported && (speed < PHYSICS.sleepThreshold || timedOutAtLowSpeed)) {
    task.restingFrames += 1;
    task.vx *= .72;
    task.vy *= .45;

    if (task.restingFrames >= PHYSICS.sleepFrames) {
      task.vx = 0;
      task.vy = 0;
      task.spin = 0;
      task.sleeping = true;
      task.motionFrames = 0;
    }
  } else {
    task.restingFrames = 0;
  }
}

function wakeTask(task) {
  task.sleeping = false;
  task.restingFrames = 0;
  task.motionFrames = 0;
}

function resolvePrizeCollisions(tasks) {
  for (let i = 0; i < tasks.length; i += 1) {
    for (let j = i + 1; j < tasks.length; j += 1) {
      separateTasks(tasks[i], tasks[j]);
    }
  }
}

function separateTasks(a, b) {
  const distanceX = (b.x + BALL_RADIUS) - (a.x + BALL_RADIUS);
  const distanceY = (b.y + BALL_RADIUS) - (a.y + BALL_RADIUS);
  const distance = Math.hypot(distanceX, distanceY);
  const minimumDistance = BALL_SIZE + PHYSICS.collisionGap;

  if (distance >= minimumDistance) return;

  const normalX = distance > .001 ? distanceX / distance : 1;
  const normalY = distance > .001 ? distanceY / distance : 0;
  const correction = (minimumDistance - distance) / 2;
  a.x -= normalX * correction;
  a.y -= normalY * correction;
  b.x += normalX * correction;
  b.y += normalY * correction;

  const relativeVelocityX = b.vx - a.vx;
  const relativeVelocityY = b.vy - a.vy;
  const velocityAlongNormal = relativeVelocityX * normalX + relativeVelocityY * normalY;

  if (velocityAlongNormal < -PHYSICS.wakeThreshold) {
    wakeTask(a);
    wakeTask(b);
    const impulse = -(1 + PHYSICS.collisionBounce) * velocityAlongNormal / 2;
    a.vx -= impulse * normalX;
    a.vy -= impulse * normalY;
    b.vx += impulse * normalX;
    b.vy += impulse * normalY;
  } else if (velocityAlongNormal < 0) {
    const restingImpulse = -velocityAlongNormal / 2;
    a.vx -= restingImpulse * normalX;
    a.vy -= restingImpulse * normalY;
    b.vx += restingImpulse * normalX;
    b.vy += restingImpulse * normalY;
  }

  clampTaskVelocity(a);
  clampTaskVelocity(b);
}

function renderTaskList() {
  taskList.innerHTML = "";

  if (state.tasks.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "Add a task to drop a mystery prize into the machine.";
    taskList.appendChild(empty);
    return;
  }

  state.tasks.forEach(task => {
    const item = document.createElement("li");
    item.className = `task-item${task.done ? " done" : ""}${task.id === state.lastPickedId ? " picked" : ""}`;

    const check = document.createElement("button");
    check.className = "task-check";
    check.type = "button";
    check.textContent = task.done ? "OK" : "";
    check.setAttribute("aria-label", task.done ? "Mark task incomplete" : "Mark task done");
    check.addEventListener("click", () => toggleDone(task.id));

    const text = document.createElement("span");
    text.className = "task-text";
    text.textContent = task.text;

    const remove = document.createElement("button");
    remove.className = "delete-task";
    remove.type = "button";
    remove.textContent = "X";
    remove.setAttribute("aria-label", "Delete task");
    remove.addEventListener("click", () => deleteTask(task.id));

    item.append(check, text, remove);
    taskList.appendChild(item);
  });
}

function moveClaw(direction) {
  if (state.busy) return;
  state.clawX = Math.max(8, Math.min(92, state.clawX + direction * 7));
  clawRig.style.setProperty("--x", state.clawX);
}

function getDropDistance() {
  const clawRect = claw.getBoundingClientRect();
  const floorY = prizePit.getBoundingClientRect().bottom;
  return Math.max(0, floorY - clawRect.bottom - 3);
}

function getCollidingTask() {
  const clawRect = claw.getBoundingClientRect();
  const pitRect = prizePit.getBoundingClientRect();
  const clawHitbox = {
    left: clawRect.left + 12,
    right: clawRect.right - 12,
    top: clawRect.top + 24,
    bottom: clawRect.bottom - 5
  };

  const capsules = [...prizePit.querySelectorAll(".capsule")];
  let bestMatch = null;

  capsules.forEach(capsule => {
    const task = state.tasks.find(item => item.id === capsule.dataset.id);
    if (!task || task.claimed || task.picked) return;

    const centerX = pitRect.left + task.x + BALL_RADIUS;
    const centerY = pitRect.top + task.y + BALL_RADIUS;
    const closestX = Math.max(clawHitbox.left, Math.min(centerX, clawHitbox.right));
    const closestY = Math.max(clawHitbox.top, Math.min(centerY, clawHitbox.bottom));
    const distance = Math.hypot(centerX - closestX, centerY - closestY);

    if (distance > BALL_RADIUS) return;

    const contactDepth = BALL_RADIUS - distance;
    if (!bestMatch || contactDepth > bestMatch.contactDepth) {
      bestMatch = {
        contactDepth,
        task
      };
    }
  });

  return bestMatch?.task || null;
}

function setPickedMessage(kicker, message) {
  pickedCard.innerHTML = "";
  const label = document.createElement("span");
  label.className = "picked-kicker";
  label.textContent = kicker;

  const taskName = document.createElement("strong");
  taskName.textContent = message;
  pickedCard.append(label, taskName);
}

function setChuteMessage(kicker, message) {
  chuteReveal.innerHTML = "";
  const label = document.createElement("span");
  label.textContent = kicker;

  const taskName = document.createElement("strong");
  taskName.textContent = message;
  chuteReveal.append(label, taskName);
}

function wait(duration) {
  return new Promise(resolve => window.setTimeout(resolve, duration));
}

function animateClawHorizontal(startX, endX, duration, onFrame) {
  return new Promise(resolve => {
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      state.clawX = startX + (endX - startX) * easedProgress;
      clawRig.style.setProperty("--x", state.clawX);
      onFrame?.();

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });
}

function animateClaw(startDrop, endDrop, duration, onFrame) {
  return new Promise(resolve => {
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const easedProgress = progress < .5
        ? 2 * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 2) / 2;
      const drop = startDrop + (endDrop - startDrop) * easedProgress;
      clawRig.style.setProperty("--drop", String(drop));

      const frameResult = onFrame?.(drop);
      if (frameResult) {
        resolve({ drop, result: frameResult });
        return;
      }

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve({ drop: endDrop, result: null });
      }
    }

    requestAnimationFrame(frame);
  });
}

function positionCarriedBall(task) {
  const capsule = prizePit.querySelector(`[data-id="${task.id}"]`);
  if (!capsule) return;

  const pitRect = prizePit.getBoundingClientRect();
  const clawRect = claw.getBoundingClientRect();
  task.x = clawRect.left + clawRect.width / 2 - pitRect.left - BALL_RADIUS;
  task.y = clawRect.top - pitRect.top + 56;
  task.vx = 0;
  task.vy = 0;
  task.spin = 0;

  capsule.style.left = `${task.x}px`;
  capsule.style.top = `${task.y}px`;
  capsule.style.setProperty("--rotation", `${task.rotation}deg`);
}

function deliverBallToChute(capsule) {
  return new Promise(resolve => {
    const startRect = capsule.getBoundingClientRect();
    const targetRect = chuteTarget.getBoundingClientRect();
    const deliveryBall = capsule.cloneNode(true);
    deliveryBall.className = "capsule carried delivery-ball";
    deliveryBall.style.left = `${startRect.left}px`;
    deliveryBall.style.top = `${startRect.top}px`;
    deliveryBall.style.width = `${startRect.width}px`;
    deliveryBall.style.height = `${startRect.height}px`;
    document.body.appendChild(deliveryBall);
    capsule.style.opacity = "0";

    const targetX = targetRect.left + targetRect.width / 2 - startRect.width / 2;
    const targetY = targetRect.top + targetRect.height / 2 - startRect.height / 2;
    const startTime = performance.now();
    const duration = 640;

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const horizontalProgress = Math.min(1, progress * 1.45);
      const dropProgress = Math.max(0, (progress - .22) / .78);
      const x = startRect.left + (targetX - startRect.left) * horizontalProgress;
      const y = startRect.top + (targetY - startRect.top) * dropProgress * dropProgress;
      const rotation = progress * 420;
      deliveryBall.style.left = `${x}px`;
      deliveryBall.style.top = `${y}px`;
      deliveryBall.style.transform = `rotate(${rotation}deg)`;

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        deliveryBall.classList.add("collected");
        window.setTimeout(() => {
          deliveryBall.remove();
          resolve();
        }, 170);
      }
    }

    requestAnimationFrame(frame);
  });
}

async function grabTask() {
  if (state.busy) return;

  if (!state.tasks.some(task => !task.done && !task.claimed)) {
    setPickedMessage("Machine empty", "Add a task to start grabbing.");
    taskInput.focus();
    return;
  }

  recordDailyUse();
  state.busy = true;
  playfield.focus();
  clawRig.classList.add("is-moving");
  clawRig.style.setProperty("--drop", "0");

  const maximumDrop = getDropDistance();
  const descent = await animateClaw(0, maximumDrop, 720, () => getCollidingTask());
  const task = descent.result;

  if (task) {
    task.picked = true;
    state.carryingId = task.id;
    claw.classList.add("grabbing");

    const capsule = prizePit.querySelector(`[data-id="${task.id}"]`);
    capsule?.classList.add("carried");
    positionCarriedBall(task);

    await animateClaw(descent.drop, 0, Math.max(260, descent.drop * 1.55), () => {
      positionCarriedBall(task);
      return null;
    });

    positionCarriedBall(task);
    setChuteMessage("Prize incoming", "Mystery task dropping...");
    await animateClawHorizontal(state.clawX, 90, 520, () => positionCarriedBall(task));
    claw.classList.remove("grabbing");
    await deliverBallToChute(capsule);

    state.lastPickedId = task.id;
    state.carryingId = null;
    task.picked = false;
    task.claimed = true;
    lastPrize.textContent = task.text;
    setChuteMessage("You got", task.text);
    setPickedMessage("You grabbed", task.text);
    screenFlash.classList.remove("active");
    void screenFlash.offsetWidth;
    screenFlash.classList.add("active");
  } else {
    claw.classList.add("missed");
    setPickedMessage("So close", "The claw missed. Line it up with a task ball.");
    await wait(100);
    await animateClaw(maximumDrop, 0, Math.max(280, maximumDrop * 1.45));
  }

  clawRig.style.setProperty("--drop", "0");
  clawRig.classList.remove("is-moving");
  claw.classList.remove("grabbing");
  claw.classList.remove("missed");
  state.busy = false;
  saveTasks();
  render();
}

function addTask(text) {
  state.tasks.push(createTask(text));
  saveTasks();
  render();
}

function toggleDone(id) {
  const task = state.tasks.find(item => item.id === id);
  if (!task) return;
  task.done = !task.done;
  if (task.done && state.lastPickedId === id) {
    setPickedMessage("Prize complete", "Nice. Grab another mystery task.");
  }
  if (!task.done && task.claimed) {
    task.claimed = false;
    resetTaskDrop(task);
  }
  saveTasks();
  render();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(task => task.id !== id);
  if (state.lastPickedId === id) {
    state.lastPickedId = null;
    lastPrize.textContent = "None";
  }
  saveTasks();
  render();
}

taskForm.addEventListener("submit", event => {
  event.preventDefault();
  const text = taskInput.value.trim();
  if (!text) return;
  addTask(text);
  taskInput.value = "";
  taskInput.focus();
});

document.querySelector("#move-left").addEventListener("click", () => moveClaw(-1));
document.querySelector("#move-right").addEventListener("click", () => moveClaw(1));
document.querySelector("#grab-task").addEventListener("click", grabTask);
document.querySelector("#clear-done").addEventListener("click", () => {
  state.tasks = state.tasks.filter(task => !task.done);
  saveTasks();
  render();
});

window.addEventListener("keydown", event => {
  if (event.target.matches("input")) return;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    moveClaw(-1);
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    moveClaw(1);
  }

  if (event.code === "Space") {
    event.preventDefault();
    grabTask();
  }
});

loadTasks();
loadStreak();
render();
