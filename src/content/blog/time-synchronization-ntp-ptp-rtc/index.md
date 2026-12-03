---
title: "Sensor Time Synchronization"
slug: "time-synchronization-ntp-ptp-rtc"
date: "2026-12-03"
createdAt: "2026-12-03T13:54:19+09:00"
category: "시스템 통합"
tags: [NTP, PTP, RTC, ROS 2, Sensor Fusion]
summary: "RTC 부팅 시각, NTP·PTP 시계 보정, LiDAR·IMU·카메라의 측정 타임스탬프 검증."
---

LiDAR와 IMU를 융합하려면 같은 순간에 얻은 두 측정값을 같은 시간축에 놓아야 한다. 로봇 한 대 안에서 위치를 추정하는 데는 제어기와 센서 간 정렬이면 충분하다. 서로 다른 로봇의 기록이나 외부 로그까지 합치려면 UTC 같은 공통 기준도 필요하다. [ROS 2 Clock and Time](https://design.ros2.org/articles/clock_and_time.html)

## 기준 시계

| 기준 | 쓰임 | 확인할 항목 |
| --- | --- | --- |
| RTC(Real-Time Clock) | 전원 차단 중 시각 유지, 부팅 시 초기 날짜 제공 | RTC 장치, 백업 전원, 전원 차단 후 시각 |
| 시스템 시계 | 운영체제의 현재 시각. Linux의 `CLOCK_REALTIME` | UTC 오차, 큰 시각 보정, 부팅 직후 시각 |
| 단조 시계 | 같은 부팅 내의 경과시간과 타임아웃 | 시스템 날짜를 조정해도 경과시간이 건너뛰지 않는지 |
| 센서 시계 | 측정 시각 또는 센서 부팅 후 경과시간 | 기준 시점, 단위, 재시작 후 초기화, 타임스탬프가 찍히는 위치 |

**오프셋**은 같은 순간을 두 시계가 다르게 읽는 차이다. **주파수 오차**는 두 시계가 서로 다른 속도로 가면서 오프셋을 바꾸는 원인이다. 두 시계를 처음에 한 번 맞춰도 주파수 차이가 있으면 시간이 지나며 다시 어긋난다. [RFC 5905 용어 정의](https://www.rfc-editor.org/rfc/rfc5905.html#section-4)

## RTC와 부팅

<figure class="post-figure post-figure--diagram">

![버튼 전지가 장착된 DS3231 RTC 모듈](./ds3231-rtc-module.jpg)

<figcaption>배터리 백업을 사용하는 DS3231 RTC 모듈. Suyash.dwivedi. <a href="https://commons.wikimedia.org/wiki/File:DS3231_based_RTC_module.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</figcaption>
</figure>

RTC는 백업 전원이 공급되는 동안 날짜와 시각을 유지한다. 부팅 때 운영체제가 RTC를 읽어 시스템 시계의 초기값으로 쓸 수 있다. RTC가 없는 장비는 마지막으로 저장한 시각에서 이어갈 수 있고, 전원 차단 중 실제로 흐른 시간은 외부 시각원을 만나야 복원할 수 있다. [Linux RTC](https://docs.kernel.org/admin-guide/rtc.html) · [systemd의 부팅 시각 복원](https://www.freedesktop.org/software/systemd/man/latest/systemd-timesyncd.service.html)

데이터시트의 ppm은 운용 시간으로 환산하면 읽기 쉽다. DS3231의 사양은 0~40°C에서 ±2 ppm이다. 오차율이 2 ppm으로 하루 동안 일정하다고 가정하면 약 `86,400 s × 0.000002 = 0.173 s`가 누적된다. 개별 장치의 정확도에는 온도·노화·초기 오차도 반영된다. [Analog Devices DS3231 데이터시트](https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf)

## NTP

NTP(Network Time Protocol)는 네트워크로 접근할 수 있는 기준 서버에서 시각을 받아 시스템 시계를 보정한다. 인터넷과 사설망 모두에서 쓸 수 있다. 클라이언트가 요청을 보내고 응답을 받는 동안 양쪽의 송수신 시각 네 개로 오프셋과 왕복 지연을 추정한다. [RFC 5905 시각 교환](https://www.rfc-editor.org/rfc/rfc5905.html#section-8)

```text
클라이언트                        서버
t1 요청 송신 ───────────────────→ t2 요청 수신
t4 응답 수신 ←─────────────────── t3 응답 송신

왕복 지연 = (t4 − t1) − (t3 − t2)
시계 오프셋(서버 − 클라이언트) = [(t2 − t1) + (t3 − t4)] / 2
```

`t1=1000`, `t2=1014`, `t3=1016`, `t4=1012` ms이면 왕복 지연은 10 ms, 서버 시계는 9 ms 앞선 것으로 추정한다. 서버 응답 준비에 걸린 2 ms는 왕복 지연 계산에서 빠진다. 두 편도의 네트워크 지연을 같다고 가정하므로, 실제 편도 지연 차이가 4 ms라면 오프셋 추정치에 2 ms의 편향이 생긴다. [RFC 5905](https://www.rfc-editor.org/rfc/rfc5905.html#section-8)

운용 중에는 선택된 서버와 최근 오프셋, 응답 도달 여부를 함께 본다. 여러 시각원을 비교하면 한 서버의 시각이 틀어지거나 응답이 끊긴 경우를 판단하기 쉽다. 절대 시각이 필요한 현장에서는 내부망에서 계속 접근할 수 있는 기준 서버를 둘 수 있다. [RFC 8633 NTP 운영 권고](https://www.rfc-editor.org/rfc/rfc8633.html#section-3.2) · [chronyc 상태 조회](https://chrony-project.org/doc/4.6/chronyc.html)

## PTP

PTP(Precision Time Protocol)는 네트워크 안의 기준 시계인 그랜드마스터(grandmaster)에 장치 시계를 맞춘다. 예를 들어 이더넷 LiDAR를 제어기 시계에 맞춘 뒤 드라이버가 그 시각을 ROS 메시지에 실을 수 있다. 양쪽의 PTP 도메인, 프로파일, 전송 방식과 지연 측정 방식이 호환되어야 한다. [IEEE 1588-2019](https://standards.ieee.org/ieee/1588/6825/) · [LinuxPTP ptp4l](https://www.linuxptp.org/documentation/ptp4l/)

<figure class="post-figure post-figure--diagram">

![PTP 2단계 E2E 방식에서 기준 시계와 센서가 Sync, Follow_Up, Delay_Req, Delay_Resp를 교환하는 순서](./ptp-e2e-exchange.png)

<figcaption>PTP 2단계 E2E 교환. Follow_Up은 기준 시계의 Sync 송신 시각 t₁을, Delay_Resp는 Delay_Req 수신 시각 t₄를 전달한다.</figcaption>
</figure>

그림에서 센서가 기록하는 시각은 `t2`(Sync 수신)와 `t3`(Delay_Req 송신)다. 대칭 경로를 가정하고 중간 장비의 보정 항을 생략하면 `(t2 − t1) + (t4 − t3)`의 절반이 평균 편도 지연이고, 두 항의 차이를 반으로 나누면 센서 시계의 오프셋을 얻는다. 실제 구성에서 스위치가 PTP를 지원하면 장비에서 생기는 지연을 보정하거나, 다음 구간에 기준 시각을 다시 전달할 수 있다. [IEEE 1588-2019](https://standards.ieee.org/ieee/1588/6825/) · [IETF PTP 엔터프라이즈 프로파일](https://www.rfc-editor.org/rfc/rfc9760.html)

<figure class="post-figure post-figure--diagram">

![PCIe 커넥터와 RJ45 포트가 보이는 Intel 82574L 이더넷 카드](./intel-82574l-ethernet-card.jpg)

<figcaption>IEEE 1588 타임스탬프를 지원하는 Intel 82574L 이더넷 카드. Dsimic. <a href="https://commons.wikimedia.org/wiki/File:An_Intel_82574L_Gigabit_Ethernet_NIC,_PCI_Express_x1_card.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a> · <a href="https://www.intel.com/content/www/us/en/products/sku/32209/intel-82574l-gigabit-ethernet-controller/specifications.html">Intel 사양</a>.</figcaption>
</figure>

- **소프트웨어 타임스탬프**는 커널의 네트워크 처리 경로에서 찍는다. NIC까지 남은 처리 시간과 큐 지연이 오차에 들어올 수 있다. [Linux 네트워크 타임스탬프](https://docs.kernel.org/networking/timestamping.html)
- **하드웨어 타임스탬프**는 지원 NIC가 송수신 지점 가까이에서 찍는다. Linux는 NIC에 있는 PTP Hardware Clock(PHC)을 `/dev/ptpN`으로 노출할 수 있다. `ethtool -T`로 NIC와 드라이버의 지원을 확인한다. [Linux PHC](https://docs.kernel.org/driver-api/ptp.html)
- **PHC와 시스템 시계**는 별개의 시계다. 하드웨어 타임스탬프를 쓰는 구성에서 `ptp4l`은 네트워크 동기화를, `phc2sys`는 두 로컬 시계 사이의 보정을 맡을 수 있다. 보정 방향과 PTP 시간척도·UTC 간 오프셋을 함께 확인한다. [LinuxPTP phc2sys](https://www.linuxptp.org/documentation/phc2sys/)

## 센서 타임스탬프

| 센서 | 우선 사용할 시각 | 확인할 항목 |
| --- | --- | --- |
| LiDAR | 센서가 기록한 점 또는 스캔 취득 시각 | 헤더가 스캔 시작·종료 중 어느 쪽인지, 점별 상대 시각과 단위 |
| IMU | 센서 샘플 시각. 부팅 경과시간이면 제어기 시간으로 환산 | 샘플 간격, 센서 리셋, UART·USB 지연, 오프셋 변화 |
| 카메라 | 하드웨어 트리거 또는 노출 시각 | 노출 시점의 정의, 프레임 버퍼·디코딩 지연 |

제어기가 샘플을 받은 순간과 센서가 측정한 순간 사이에는 센서 내부 처리, 전송, 드라이버 대기 시간이 있다. 수신 시각으로 IMU의 부팅 경과시간을 환산하면 샘플 리듬은 보존할 수 있지만, 일정한 전송 지연도 오프셋으로 들어갈 수 있다. 장치가 지원하면 공통 트리거 또는 외부 펄스를 양쪽에서 기록해 실제 취득 시각 차이를 확인한다. [Linux PHC 외부 이벤트 타임스탬프](https://docs.kernel.org/driver-api/ptp.html)

50 ms 차이는 시속 3.6 km(1 m/s)로 이동할 때 5 cm의 위치 차이에 해당한다. 초당 45°로 회전하면 자세가 2.25° 어긋나고, 5 m 앞의 점은 옆으로 약 20 cm 이동해 보일 수 있다. 정지 상태의 정합을 확인한 뒤 이동과 회전에서도 비교한다.

## 오프라인 구성

```text
RTC 또는 저장 시각 ─────────→ 제어기 시스템 시계
외부 NTP · UTC가 필요할 때 ─→     │
                                  ├─ PTP ─────→ 유선 LiDAR 시계
                                  └─ 시각 환산 ← 시리얼 IMU 경과시간
```

장비 한 대가 공통 기준을 제공하면 인터넷 연결이 끊겨도 해당 장비와 센서 간 동기화를 유지할 수 있다. 외부 로그와 합칠 계획이면 녹화 전에 UTC를 확인한다. 운용 중 시스템 시계가 크게 뛰면 센서 변환식과 TF·추정기 버퍼에 이전 시간축의 데이터가 남을 수 있다. 시각 정정 시점을 기록하고, 필요한 구성요소를 새 시간축으로 초기화한다. [systemd-timesyncd의 시각 보정](https://www.freedesktop.org/software/systemd/man/latest/systemd-timesyncd.service.html) · [ROS 2의 시간 점프](https://design.ros2.org/articles/clock_and_time.html)

## 검증

```bash
timedatectl status                    # 시스템 시각, RTC, NTP 상태
timedatectl timesync-status           # systemd-timesyncd가 선택한 서버와 오프셋
ethtool -T eth0                        # 실제 센서 연결 NIC로 변경
sudo pmc -u -b 0 'GET PORT_DATA_SET'   # 로컬 ptp4l 포트 상태
ros2 topic echo /lidar_points --once --field header
```

1. **부팅 시각** — 전원을 완전히 내렸다가 올린 직후 시스템 시각과 RTC를 확인한다. 시간이 초기화되면 RTC 백업 전원과 부팅 시각 복원 경로를 확인한다.
2. **PTP 잠금** — 제어기 포트가 `MASTER` 상태인지 확인하고, LiDAR 자체 화면에서도 기준 시계 추종 상태를 확인한다. `pmc` 예시는 로컬 프로세스의 상태를 조회한다. [LinuxPTP pmc](https://www.linuxptp.org/documentation/pmc/)
3. **ROS 헤더** — 센서의 헤더 시각, 제어기 수신 시각, 연속 샘플 간격을 여러 프레임에서 비교한다. 연 단위 차이는 시각의 기점과 단위를, 수십 초 차이는 UTC·PTP 시간척도 변환을 우선 확인한다.
4. **센서 간 오차** — 같은 트리거 또는 센서들이 함께 관측한 사건의 시각을 비교한다. 헤더와 수신 시각의 차이에는 전송·처리 시간이 섞이므로, 센서 간 측정 오차는 별도로 본다.
