// 묶음 복사가 끝나면 임시 서버 모듈을 지워, 서명할 디스크 공간을 남깁니다.
const fs = require("fs");
const path = require("path");

exports.default = async function afterPackMas() {
  const staged = path.join(__dirname, "..", "build", "mas-runtime");
  fs.rmSync(staged, { recursive: true, force: true });
};
