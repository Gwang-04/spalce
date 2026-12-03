(function () {
  "use strict";

  var config = window.SPLACE_FIREBASE_CONFIG || {};
  var required = ["apiKey", "authDomain", "projectId", "appId"];
  var enabled =
    location.protocol !== "file:" &&
    required.every(function (key) {
      return typeof config[key] === "string" && config[key].trim() !== "";
    });
  var useEmulators = window.SPLACE_USE_FIREBASE_EMULATORS === true;
  var activeProfile = null;
  var cooldownMs = 5000;
  var sdkVersion = "10.14.1";
  var sdkBase = "https://www.gstatic.com/firebasejs/" + sdkVersion + "/";

  window.SPLACE_FIREBASE_ENABLED = enabled;
  window.SPLACE_FIREBASE = null;
  window.SPLACE_FIREBASE_READY = enabled ? initialize() : Promise.resolve(null);

  function loadScript(name) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = sdkBase + name;
      script.onload = resolve;
      script.onerror = function () {
        reject(new Error("Firebase SDK를 불러오지 못했습니다: " + name));
      };
      document.head.appendChild(script);
    });
  }

  async function initialize() {
    try {
      if (
        useEmulators &&
        (config.projectId !== "demo-splace" ||
          !["localhost", "127.0.0.1"].includes(location.hostname))
      )
        throw new Error("로컬 Firebase 테스트 설정을 확인해 주세요.");
      await loadScript("firebase-app-compat.js");
      await loadScript("firebase-auth-compat.js");
      await loadScript("firebase-firestore-compat.js");
      var app =
        window.firebase.apps.length > 0
          ? window.firebase.app()
          : window.firebase.initializeApp(config);
      var auth = app.auth();
      var db = app.firestore();
      if (useEmulators) {
        auth.useEmulator("http://127.0.0.1:9099");
        db.useEmulator("127.0.0.1", 8080);
      }
      await auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
      await new Promise(function (resolve, reject) {
        var unsubscribe = null;
        unsubscribe = auth.onAuthStateChanged(function (user) {
          if (unsubscribe) unsubscribe();
          resolve(user);
        }, reject);
      });
      window.SPLACE_FIREBASE = {
        auth: auth,
        db: db,
        cooldownMs: cooldownMs,
        signIn: signIn,
        createAccount: createAccount,
        getUser: getUser,
        restoreSession: restoreSession,
        signOut: async function () {
          await auth.signOut();
          activeProfile = null;
        },
        loadRoomSnapshot: loadRoomSnapshot,
        subscribeRoomPixels: subscribeRoomPixels,
        submitRoomPixel: submitRoomPixel,
        submitFloorPixel: submitFloorPixel,
        subscribeFloorPixels: subscribeFloorPixels,
        subscribeAllFloorPixels: subscribeAllFloorPixels,
        getCooldownRemaining: getCooldownRemaining,
        watchWhilePageOpen: watchWhilePageOpen,
      };
      return window.SPLACE_FIREBASE;
    } catch (error) {
      return null;
    }
  }

  function studentEmail(studentId) {
    return studentId + "@student.splace.invalid";
  }

  function profileReference(uid) {
    return window.SPLACE_FIREBASE.db.collection("users").doc(uid);
  }

  function cacheProfile(profile, uid) {
    var department = getDepartmentById(profile.departmentId);
    if (!department) throw new Error("등록되지 않은 학과 프로필입니다.");
    activeProfile = {
      uid: uid,
      studentId: profile.studentId,
      departmentId: department.id,
      departmentName: department.name,
    };
    return getUser();
  }

  function getUser() {
    var authUser = window.SPLACE_FIREBASE.auth.currentUser;
    if (!authUser || !activeProfile || activeProfile.uid !== authUser.uid)
      return null;
    return Object.assign({}, activeProfile);
  }

  async function restoreSession() {
    var auth = window.SPLACE_FIREBASE.auth;
    if (!auth.currentUser) return null;
    try {
      return await readProfile(auth.currentUser);
    } catch (error) {
      if (error.code !== "splace/profile-missing") throw error;
      await auth.signOut();
      activeProfile = null;
      return null;
    }
  }

  async function readProfile(user) {
    if (!user) throw new Error("로그인이 필요합니다.");
    var snapshot = await profileReference(user.uid).get({ source: "server" });
    if (!snapshot.exists) {
      var missing = new Error(
        "계정 프로필이 없습니다. 계정 만들기를 다시 진행해 주세요.",
      );
      missing.code = "splace/profile-missing";
      throw missing;
    }
    var profile = snapshot.data();
    if (
      user.email !== studentEmail(profile.studentId) ||
      !/^\d{8}$/.test(profile.studentId) ||
      !getDepartmentById(profile.departmentId)
    )
      throw new Error("Firebase 계정 프로필이 올바르지 않습니다.");
    return cacheProfile(profile, user.uid);
  }

  async function signIn(studentId, password) {
    var credential =
      await window.SPLACE_FIREBASE.auth.signInWithEmailAndPassword(
        studentEmail(studentId),
        password,
      );
    return readProfile(credential.user);
  }

  async function createAccount(studentId, password, departmentId) {
    var auth = window.SPLACE_FIREBASE.auth;
    var credential;
    try {
      credential = await auth.createUserWithEmailAndPassword(
        studentEmail(studentId),
        password,
      );
    } catch (error) {
      if (error.code !== "auth/email-already-in-use") throw error;
      credential = await auth.signInWithEmailAndPassword(
        studentEmail(studentId),
        password,
      );
      var existing = await profileReference(credential.user.uid).get({
        source: "server",
      });
      if (existing.exists) {
        await auth.signOut();
        var duplicate = new Error("이미 가입된 학번입니다. 로그인해 주세요.");
        duplicate.code = "splace/account-exists";
        throw duplicate;
      }
    }
    var profile = {
      studentId: studentId,
      departmentId: departmentId,
      createdAt: window.firebase.firestore.FieldValue.serverTimestamp(),
    };
    try {
      await profileReference(credential.user.uid).set(profile);
      return cacheProfile(profile, credential.user.uid);
    } catch (error) {
      await auth.signOut();
      throw error;
    }
  }

  function floorReference(location) {
    return window.SPLACE_FIREBASE.db
      .collection("buildings")
      .doc(location.buildingId)
      .collection("floors")
      .doc(location.floorId);
  }

  function roomReference(location) {
    return floorReference(location).collection("rooms").doc(location.roomId);
  }

  function snapshotFromDocuments(location, config, documents) {
    var pixels = documents.map(function (document) {
      var pixel = document.data();
      if (pixel.roomId !== location.roomId || pixel.version !== config.version)
        throw new Error("Firestore 픽셀의 방 또는 데이터 버전이 다릅니다.");
      return {
        roomId: location.roomId,
        x: pixel.x,
        y: pixel.y,
        color: pixel.color,
        departmentId: pixel.departmentId,
      };
    });
    var state = createRoomState(location.roomId, config);
    var snapshot = {
      roomId: location.roomId,
      version: config.version,
      columns: config.columns,
      rows: config.rows,
      pixels: pixels,
    };
    if (!state.replaceSnapshot(snapshot))
      throw new Error("Firestore 호실 픽셀 데이터의 형식이 올바르지 않습니다.");
    return state.getSnapshot();
  }

  async function loadRoomSnapshot(location, config) {
    var collection = roomReference(location).collection("pixels");
    var result = await collection.get({ source: "server" });
    return snapshotFromDocuments(location, config, result.docs);
  }

  function subscribeRoomPixels(location, config, onSnapshot, onError) {
    return watchDocuments(
      roomReference(location).collection("pixels"),
      function (documents, online) {
        onSnapshot(snapshotFromDocuments(location, config, documents), online);
      },
      onError,
    );
  }

  async function submitRoomPixel(location, config, attempt) {
    var user = getUser();
    if (!user) throw new Error("다시 로그인해 주세요.");
    var accepted = {
      roomId: location.roomId,
      x: attempt.x,
      y: attempt.y,
      color: attempt.color,
      departmentId: user.departmentId,
    };
    if (!createRoomState(location.roomId, config).validate(accepted))
      throw new Error("픽셀 좌표 또는 색상 형식이 올바르지 않습니다.");

    var pixels = roomReference(location).collection("pixels");
    await writePixel(pixels, location, config.version, accepted, user.uid);
    return accepted;
  }

  async function submitFloorPixel(location, floor, attempt) {
    var user = getUser();
    if (!user) throw new Error("다시 로그인해 주세요.");
    var accepted = {
      x: attempt.x,
      y: attempt.y,
      color: attempt.color,
      departmentId: user.departmentId,
    };
    if (!validFloorPixel(getFloorGrid(floor), accepted))
      throw new Error("도면의 실내 칸을 선택해 주세요.");
    var pixels = floorReference(location).collection("floorPixels");
    await writePixel(
      pixels,
      location,
      floor.layout.version,
      accepted,
      user.uid,
    );
    return accepted;
  }

  async function writePixel(pixels, location, version, pixel, uid) {
    var db = window.SPLACE_FIREBASE.db;
    var pixelRef = pixels.doc(pixel.x + "_" + pixel.y);
    var cooldownRef = db.collection("userCooldowns").doc(uid);
    var timestamp = window.firebase.firestore.FieldValue.serverTimestamp();
    await db.runTransaction(async function (transaction) {
      var remaining = cooldownRemaining(await transaction.get(cooldownRef));
      if (remaining > 0) {
        var wait = new Error("대기 시간이 끝나면 다시 색칠할 수 있어요.");
        wait.code = "splace/cooldown";
        wait.remainingMs = remaining;
        throw wait;
      }
      transaction.set(
        pixelRef,
        Object.assign({}, location, pixel, {
          version: version,
          color: pixel.color.toUpperCase(),
          updatedBy: uid,
          updatedAt: timestamp,
        }),
      );
      transaction.set(cooldownRef, {
        lastPaintAt: timestamp,
        lastPixel: pixelRef,
      });
    });
  }

  function watchDocuments(query, onSnapshot, onError) {
    return query.onSnapshot(
      { includeMetadataChanges: true },
      function (result) {
        if (result.metadata.hasPendingWrites) return;
        try {
          onSnapshot(result.docs, !result.metadata.fromCache);
        } catch (error) {
          onError(error);
        }
      },
      onError,
    );
  }

  function watchFloorDocuments(query, onSnapshot, onError) {
    return watchDocuments(
      query,
      function (documents, online) {
        var pixels = [];
        documents.forEach(function (document) {
          var path = document.ref.path.split("/");
          var pixel = document.data();
          if (
            path.length === 6 &&
            path[0] === "buildings" &&
            path[2] === "floors" &&
            path[4] === "floorPixels" &&
            path[1] === pixel.buildingId &&
            path[3] === pixel.floorId &&
            document.id === pixel.x + "_" + pixel.y
          )
            pixels.push(pixel);
        });
        onSnapshot(pixels, online);
      },
      onError,
    );
  }

  function subscribeFloorPixels(location, onSnapshot, onError) {
    return watchFloorDocuments(
      floorReference(location).collection("floorPixels"),
      onSnapshot,
      onError,
    );
  }

  function subscribeAllFloorPixels(onSnapshot, onError) {
    return watchFloorDocuments(
      window.SPLACE_FIREBASE.db.collectionGroup("floorPixels"),
      onSnapshot,
      onError,
    );
  }

  function watchWhilePageOpen(start) {
    var unsubscribe = start();
    window.addEventListener("pagehide", function () {
      if (unsubscribe) unsubscribe();
      unsubscribe = null;
    });
    window.addEventListener("pageshow", function (event) {
      if (event.persisted && !unsubscribe) unsubscribe = start();
    });
  }

  function cooldownRemaining(snapshot) {
    var lastPaintAt = snapshot.exists && snapshot.data().lastPaintAt;
    if (!lastPaintAt) return 0;
    return Math.max(
      0,
      Math.min(cooldownMs, cooldownMs - (Date.now() - lastPaintAt.toMillis())),
    );
  }

  async function getCooldownRemaining() {
    var user = getUser();
    if (!user) return 0;
    var snapshot = await window.SPLACE_FIREBASE.db
      .collection("userCooldowns")
      .doc(user.uid)
      .get({ source: "server" });
    return cooldownRemaining(snapshot);
  }
})();
