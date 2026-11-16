document.addEventListener("DOMContentLoaded", function () {
  var form = document.getElementById("loginForm");
  var input = document.getElementById("studentId");
  var select = document.getElementById("department");
  var button = document.getElementById("loginButton");
  var existingUser = getLoginUser();
  var preview = document.getElementById("departmentPreview");
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    var option = document.createElement("option");
    option.value = department.id;
    option.textContent = department.name;
    select.appendChild(option);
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
  input.addEventListener("input", function () { showFieldError(input, ""); });
  select.addEventListener("change", function () {
    showFieldError(select, "");
    updatePreview();
  });
  updatePreview();
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var studentId = input.value.trim();
    var department = getDepartmentById(select.value);
    var idError = /^\d{8}$/.test(studentId) ? "" : "학번은 숫자 8자리로 입력해 주세요.";
    var departmentError = department ? "" : "소속 학과를 선택해 주세요.";
    showFieldError(input, idError);
    showFieldError(select, departmentError);
    if (idError || departmentError) {
      (idError ? input : select).focus();
      return;
    }
    var user = { studentId: studentId, departmentId: department.id, departmentName: department.name };
    if (!writeSavedObject("splaceUser", user)) return;
    button.disabled = true;
    button.textContent = "캠퍼스 입장 중…";
    location.href = getLoginDestination();
  });
});
