document.addEventListener("DOMContentLoaded", function () {
  var form = document.getElementById("loginForm");
  var input = document.getElementById("studentId");
  var password = document.getElementById("password");
  var select = document.getElementById("department");
  var button = document.getElementById("loginButton");
  var modeButton = document.getElementById("accountModeButton");
  var departmentGroup = document.getElementById("departmentGroup");
  var note = document.querySelector(".login-note");
  var remote = window.SPLACE_FIREBASE_ENABLED;
  var creatingAccount = false;
  var existingUser = getLoginUser();
  var preview = document.getElementById("departmentPreview");
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    var option = document.createElement("option");
    option.value = department.id;
    option.textContent = department.name;
    select.appendChild(option);
  }
  if (remote) {
    document.getElementById("loginModeBadge").textContent = "Firebase 로그인";
    password.closest(".form-group").hidden = false;
    password.required = true;
    modeButton.hidden = false;
    departmentGroup.hidden = true;
    button.textContent = "로그인";
    note.textContent =
      "학번과 비밀번호로 로그인합니다. 새 계정은 학번 8자리와 비밀번호 8자 이상으로 만듭니다.";
  } else {
    password.closest(".form-group").hidden = true;
    note.textContent =
      "Firebase 설정 전 로컬 데모 모드입니다. 학번과 학과를 입력해 입장합니다.";
  }
  if (existingUser) {
    input.value = existingUser.studentId;
    select.value = existingUser.departmentId;
    document.getElementById("continueSession").hidden = false;
    document.getElementById("continueLink").href = getLoginDestination();
  }
  function showFieldError(field, message) {
    document.getElementById(field.id + "Error").textContent = message;
    field.setAttribute("aria-invalid", message ? "true" : "false");
  }
  function updatePreview() {
    var department = getDepartmentById(select.value);
    preview.hidden = !department;
    if (department) {
      preview.style.setProperty("--department-color", department.color);
      preview.textContent = department.name;
    }
  }
  input.addEventListener("input", function () {
    showFieldError(input, "");
  });
  password.addEventListener("input", function () {
    showFieldError(password, "");
  });
  select.addEventListener("change", function () {
    showFieldError(select, "");
    updatePreview();
  });
  updatePreview();
  modeButton.addEventListener("click", function () {
    creatingAccount = !creatingAccount;
    departmentGroup.hidden = !creatingAccount;
    document.getElementById("formTitle").textContent = creatingAccount
      ? "계정 만들기"
      : "캠퍼스 입장";
    button.textContent = creatingAccount ? "계정 만들기" : "로그인";
    modeButton.textContent = creatingAccount
      ? "이미 계정이 있나요? 로그인"
      : "처음 이용하시나요? 계정 만들기";
    password.autocomplete = creatingAccount
      ? "new-password"
      : "current-password";
  });
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (button.disabled) return;
    var studentId = input.value.trim();
    var passwordValue = password.value;
    var department = getDepartmentById(select.value);
    var idError = /^\d{8}$/.test(studentId)
      ? ""
      : "학번은 숫자 8자리로 입력해 주세요.";
    var passwordError = "";
    var departmentError =
      remote && !creatingAccount
        ? ""
        : department
          ? ""
          : "소속 학과를 선택해 주세요.";
    if (remote && password.value.length < (creatingAccount ? 8 : 1))
      passwordError = creatingAccount
        ? "비밀번호는 8자 이상 입력해 주세요."
        : "비밀번호를 입력해 주세요.";
    showFieldError(input, idError);
    showFieldError(password, passwordError);
    showFieldError(select, departmentError);
    if (idError || passwordError || departmentError) {
      (idError ? input : passwordError ? password : select).focus();
      return;
    }
    button.disabled = true;
    button.textContent = remote ? "로그인 확인 중…" : "캠퍼스 입장 중…";
    if (remote) {
      modeButton.disabled = true;
      try {
        var firebaseClient = await getFirebaseClient();
        if (creatingAccount)
          await firebaseClient.createAccount(
            studentId,
            passwordValue,
            department.id,
          );
        else await firebaseClient.signIn(studentId, passwordValue);
        location.href = getLoginDestination();
      } catch (error) {
        button.disabled = false;
        modeButton.disabled = false;
        button.textContent = creatingAccount ? "계정 만들기" : "로그인";
        var message =
          {
            "auth/invalid-credential": "학번 또는 비밀번호를 확인해 주세요.",
            "auth/user-not-found": "학번 또는 비밀번호를 확인해 주세요.",
            "auth/wrong-password": "학번 또는 비밀번호를 확인해 주세요.",
            "auth/invalid-email": "학번 형식이 올바르지 않습니다.",
            "auth/weak-password": "비밀번호는 8자 이상 입력해 주세요.",
            "auth/network-request-failed": "네트워크 연결을 확인해 주세요.",
            "auth/too-many-requests":
              "요청이 많습니다. 잠시 후 다시 시도해 주세요.",
            "splace/account-exists": error.message,
            "splace/profile-missing": error.message,
          }[error.code] ||
          error.message ||
          "Firebase 로그인에 실패했습니다.";
        document.getElementById("passwordError").textContent = message;
        password.setAttribute("aria-invalid", "true");
      }
      return;
    }
    var user = {
      studentId: studentId,
      departmentId: department.id,
      departmentName: department.name,
    };
    if (!writeSavedObject("splaceUser", user)) {
      button.disabled = false;
      button.textContent = "캠퍼스 입장";
      return;
    }
    location.href = getLoginDestination();
  });
});
