---
title: "Jetson 부팅 및 서비스 준비 시간 측정"
slug: "jetson-boot-time-analysis"
date: "2026-11-23"
updated: "2026-12-04"
createdAt: "2026-11-23T03:35:52+09:00"
category: "시스템 통합"
tags: [Jetson, Linux, systemd, 부팅]
summary: "전원을 켠 시점, systemd가 서비스를 시작한 시점, 첫 정상 응답 시점을 나눠 잰다."
---

카메라 서비스가 `active`로 바뀐 뒤에도 첫 프레임은 늦게 들어올 수 있다. Jetson 부팅을 빠르게 하려면 프로세스가 언제 시작됐는지와 서비스가 실제 데이터를 언제 내보냈는지를 따로 재는 편이 좋다.

## 측정 구간

| 구간 | 볼 항목 |
| --- | --- |
| 전원 인가 → 첫 커널 로그 | 펌웨어와 부트로더를 거쳐 커널의 첫 출력이 나올 때까지 걸린 시간. 전원 인가 시점과 시리얼 로그를 같은 외부 시계로 기록한다. |
| 커널 → systemd 목표 도달 | `systemd-analyze time`과 부팅 로그로 커널, initrd, 사용자 공간에 걸린 시간을 본다. 출력 항목은 환경에 따라 다르다. |
| 서비스 시작 → 첫 유효 응답 | 서비스 로그와 실제 요청 결과를 본다. 예를 들어 외부 클라이언트에서 첫 정상 응답을 받으면 준비 완료로 기록한다. |

전원 인가부터 첫 유효 응답까지의 전체 시간은 두 시각을 같은 시계로 기록해서 구한다. Jetson Orin의 부트로더 단계는 [NVIDIA 부팅 흐름 문서](https://docs.nvidia.com/jetson/archives/r36.5/DeveloperGuide/AR/BootArchitecture/JetsonOrinSeriesBootFlow.html)에서 확인할 수 있다.

## systemd에서 지연 확인

`demo.service` 대신 측정할 서비스 이름을 넣는다.

```bash
systemd-analyze time
systemd-analyze critical-chain demo.service
systemd-analyze plot > boot.svg
systemctl show demo.service -p Type -p ActiveEnterTimestampMonotonic
journalctl -b -u demo.service -o short-monotonic
```

`critical-chain`으로 대상 서비스를 시작하기 전에 기다린 유닛을 본다. `boot.svg`를 브라우저에서 열면 여러 유닛이 동시에 올라간 구간을 볼 수 있다. 지연이 서비스 시작 전에 있는지 보려면 `ActiveEnterTimestampMonotonic`과 로그를 대조한다. 예를 들어 서비스는 일찍 활성화됐지만 애플리케이션 로그에서 카메라 열기 재시도가 이어진다면 장치 초기화와 첫 프레임 도착 시각을 따로 잰다. [systemd-analyze 매뉴얼](https://www.freedesktop.org/software/systemd/man/latest/systemd-analyze.html).

다른 서비스가 준비 완료까지 기다려야 한다면 애플리케이션에서 초기화가 끝났을 때 `READY=1`을 보내고 systemd에 `Type=notify`를 설정한다. 준비 신호를 보낼 수 있는 서비스에 적용하고, 외부에서 실제 요청을 보내 첫 정상 응답도 기록한다. [systemd 서비스 준비 신호](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html#Type=).

## 이미지 변경 전후 비교

같은 보드, 저장장치, 주변기기에서 전원 인가 시험을 반복한다. 최초 부팅은 초기 설정이 들어갈 수 있으므로 이후 부팅과 분리해서 기록한다. 비교할 때는 부팅 로그와 첫 정상 응답 시각을 함께 남겨 어떤 구간이 줄었는지 확인한다.
