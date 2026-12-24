---
title: "Linux 절전 복귀 후 센서와 통신 점검"
slug: "linux-suspend-resume-validation"
date: "2026-11-23"
updated: "2026-12-04"
createdAt: "2026-11-23T03:35:52+09:00"
category: "시스템 통합"
tags: [Linux, Suspend, IPC, TCP]
summary: "절전 복귀 후 카메라가 새 프레임을 보내고 IPC와 TCP가 다시 응답하는지 확인한다."
---

절전에서 깨어난 뒤 화면이 켜져도 카메라 프레임이나 TCP 응답이 돌아오지 않을 수 있다. 절전 전에 정상 동작을 확인하고, 깨운 뒤에는 새 데이터가 들어오기까지 걸린 시간을 잰다.

## 절전 모드 확인

```bash
cat /sys/power/state
cat /sys/power/mem_sleep
```

`mem_sleep`이 있으면 지원하는 변형이 나열되고, `mem` 요청 시 사용할 변형이 대괄호로 표시된다. `s2idle`은 suspend-to-idle, `deep`은 suspend-to-RAM이다. 지원 여부는 커널과 보드에 따라 다르다. [Linux 커널 절전 상태](https://docs.kernel.org/admin-guide/pm/sleep-states.html).

복귀 조작이 가능한 시험 장치에서 작업을 저장한 뒤 `systemctl suspend`를 실행한다. SSH로만 접근할 수 있는 장치에서는 복귀 수단부터 확보한다. [systemctl suspend](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html#suspend).

## 복귀 판정

| 대상 | 통과 조건 |
| --- | --- |
| 센서와 카메라 | 복귀 뒤에 수집한 측정값이나 프레임이 들어온다. |
| 프로세스 간 통신 | 새 요청을 보냈을 때 상대 프로세스에서 처리한 응답이 제한 시간 안에 돌아온다. |
| TCP | 기존 연결로 요청이 되는지와, 끊겼을 때 새 연결로 요청에 성공하는지를 따로 확인한다. |

USB 카메라라면 절전 전후에 아래 명령을 실행해 V4L2 장치가 보이는지와 새 프레임을 한 장 받을 수 있는지 확인한다. `/dev/video0`은 `--list-devices`에서 찾은 영상 캡처 노드로 바꾼다.

```bash
v4l2-ctl --list-devices
timeout 5s v4l2-ctl -d /dev/video0 \
  --stream-mmap --stream-count=1 --stream-to=/dev/null
```

위 명령은 장치를 새로 여는 시험이다. 절전 전에 카메라를 열어 둔 앱도 복구해야 한다면 앱을 실행한 상태에서 따로 시험하고, 프레임 번호나 캡처 시각이 복귀 후 다시 갱신되는지 본다. 앱이 장치를 독점하면 프레임 확인은 그 앱의 로그로 한다. [V4L2 스트리밍 문서](https://docs.kernel.org/userspace-api/media/v4l/mmap.html), [v4l2-ctl 매뉴얼](https://manpages.debian.org/bookworm/v4l-utils/v4l2-ctl.1.en.html).

```bash
cat /proc/sys/kernel/random/boot_id
journalctl -k -b -o short-monotonic
journalctl -b -u demo.service -o short-monotonic
```

`demo.service`는 시험 서비스 이름으로 바꾼다. 절전 전후의 부팅 ID가 바뀌면 재부팅한 경우로 기록한다. ID가 같으면 커널의 복귀 로그를 서비스의 첫 성공 또는 실패 시각과 대조한다.

같은 조건으로 반복해 성공 횟수와 복귀 시간을 남긴다. 깨움 신호와 첫 응답 시각은 같은 외부 시계로 기록한다. 새 프레임은 들어오는데 서비스가 응답하지 않으면 앱의 처리 로그와 [프로세스 간 통신](/blog/linux-ipc)을 확인한 뒤 네트워크 요청을 따로 시험한다.
