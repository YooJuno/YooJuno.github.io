---
title: "Sensor Time Synchronization"
slug: "time-synchronization-ntp-ptp-rtc"
date: "2026-12-03"
createdAt: "2026-12-03T13:54:19+09:00"
category: "시스템 통합"
tags: [NTP, PTP, RTC, ROS 2, Sensor Fusion]
summary: "회전할 때만 기둥 옆으로 밀리는 라이다 점을 예로 들어, 시계 오차와 실제 촬영 간격을 구분하고 RTC·NTP·PTP의 역할을 짚는다."
updated: "2026-12-20"
---

라이다로 찍은 기둥을 카메라 영상에 겹쳐 본다고 하자. 정지해 있을 때는 점들이 기둥 위에 잘 붙어 있다. 그런데 로봇이 코너를 돌기 시작하면 점들이 기둥 옆으로 밀리고, 멈추면 다시 맞는다. 이런 경우 센서 장착 각도를 다시 재기 전에 두 센서가 **언제 기둥을 봤는지**부터 확인할 만하다.

초당 45°로 회전하는 동안 한 센서가 50 ms 늦게 기둥을 보면 그사이 로봇이 2.25° 돈다. 5 m 앞에 있던 기둥은 로봇 기준으로 옆으로 약 20 cm 움직여 보인다.

`5 m × sin(45°/s × 0.050 s) ≈ 0.196 m`

여기서 50 ms는 어떻게 생겼을까. 한쪽 시계가 늦을 수도 있고, 두 시계는 정확하지만 카메라가 실제로 50 ms 뒤에 촬영했을 수도 있다. 센서 데이터를 합치려면 두 경우를 구별해야 한다.

## 같은 시각에 찍었는지 알아내려면

예를 들어 두 장치가 똑같은 외부 펄스를 기록할 수 있다면 다음과 같은 실험을 해 볼 수 있다. 표의 숫자는 모두 예시다.

| 기록 | 라이다 | 카메라 |
| --- | ---: | ---: |
| 같은 펄스를 감지한 시각 | 10.000 s | 10.030 s |
| 다음 측정을 기록한 시각 | 10.100 s | 10.150 s |

펄스는 동시에 도착했다고 가정했다. 카메라 시계가 라이다보다 30 ms 앞선다. 따라서 카메라에 적힌 10.150 s는 라이다 시계로 10.120 s다. 두 기록의 차이 50 ms 중 **30 ms는 시계 차이이고 나머지 20 ms는 측정 간격**이다.

앞의 30 ms는 두 시계의 차이인 오프셋을 빼서 맞춘다. 뒤의 20 ms 동안 로봇이 실제로 움직였다면 그 움직임을 따로 반영해야 한다. [nuScenes에서 라이다 점 하나를 영상에 투영한 예](/blog/lidar-camera-projection/)에서는 두 센서의 기록 시각이 43.221 ms 떨어져 있었다. 그사이의 차량 움직임을 반영하니 같은 점이 12.23 px 옮겨졌다. 기록 시각만 보고 시계가 43.221 ms 틀렸다고 결론 내릴 수 없는 이유다.

## 메시지에 적힌 시각이 가리키는 순간

카메라가 빛을 받은 뒤 영상을 전송하고, 드라이버가 버퍼에서 읽어 ROS 메시지를 만들기까지 시간이 걸린다. 수신 시각을 헤더에 넣으면 그동안의 지연도 측정 시각에 섞인다. 센서마다 헤더가 어느 순간을 가리키는지 먼저 찾아야 한다.

| 센서 | 우선 사용할 시각 | 확인할 항목 |
| --- | --- | --- |
| LiDAR | 센서가 기록한 점 또는 스캔 취득 시각 | 헤더가 스캔 시작·종료 중 어느 쪽인지, 점별 상대 시각과 단위 |
| IMU | 센서 샘플 시각. 부팅 경과시간이면 제어기 시간으로 환산 | 샘플 간격, 센서 리셋, UART·USB 지연, 오프셋 변화 |
| 카메라 | 하드웨어 트리거 또는 노출 시각 | 노출 시점의 정의, 프레임 버퍼·디코딩 지연 |

가령 10 Hz로 한 바퀴 도는 라이다는 한 스캔을 모으는 데 100 ms가 걸린다. 시작 시각을 찍은 헤더를 종료 시각으로 읽으면 처음부터 한 바퀴만큼 어긋난다. 점마다 상대 시각이 들어 있다면 단위와 기준을 확인한 다음, 기둥을 찍은 점의 시각을 구할 수 있다.

## 전원을 켰을 때와 한 시간 뒤

로봇을 켜자마자 날짜부터 틀리면 부팅 경로를 살핀다. RTC(Real-Time Clock)는 전원이 꺼진 동안에도 배터리로 시각을 유지한다. 운영체제는 이를 이용해 시스템 시계의 초기값을 정할 수 있다. RTC가 없는 장치는 마지막으로 저장한 시각에서 시작하기도 한다. [Linux RTC](https://docs.kernel.org/admin-guide/rtc.html) · [systemd의 부팅 시각 복원](https://www.freedesktop.org/software/systemd/man/latest/systemd-timesyncd.service.html)

<figure class="post-figure post-figure--diagram">

![버튼 전지가 장착된 DS3231 RTC 모듈](./ds3231-rtc-module.jpg)

<figcaption>배터리 백업을 사용하는 DS3231 RTC 모듈. Suyash.dwivedi. <a href="https://commons.wikimedia.org/wiki/File:DS3231_based_RTC_module.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</figcaption>
</figure>

처음 몇 분은 잘 맞다가 조금씩 어긋난다면 두 시계가 흐르는 속도를 비교한다. 상대 주파수 차이가 2 ppm으로 일정하면 한 시간에 `3,600 s × 0.000002 = 7.2 ms`씩 차이가 커진다. 하루면 약 173 ms다. 사진 속 [DS3231 사양서](https://www.analog.com/media/en/technical-documentation/data-sheets/ds3231.pdf)의 ±2 ppm은 0~40°C에서 이 부품에 명시된 값이다. 실제 로봇의 두 시계가 얼마나 벌어지는지는 같은 펄스를 여러 번 기록해 확인한다.

## 네트워크로 시계를 맞추는 두 가지 방법

한 대의 로봇 안에서 라이다와 카메라를 합칠 때는 두 측정을 공통 시간축에 올리면 된다. 현장 서버의 로그나 다른 차량의 기록까지 대조하려면 UTC 같은 외부 기준과의 관계도 알아야 한다.

### NTP로 서버 시각 가져오기

NTP(Network Time Protocol)는 네트워크로 접근할 수 있는 기준 서버에서 시각을 받아 시스템 시계를 보정한다. 인터넷과 사설망 모두에서 쓸 수 있다. 클라이언트가 요청을 보내고 응답을 받는 동안 양쪽의 송수신 시각 네 개로 오프셋과 왕복 지연을 추정한다. [RFC 5905 시각 교환](https://www.rfc-editor.org/rfc/rfc5905.html#section-8)

```text
클라이언트                        서버
t1 요청 송신 ───────────────────→ t2 요청 수신
t4 응답 수신 ←─────────────────── t3 응답 송신

왕복 지연 = (t4 − t1) − (t3 − t2)
시계 오프셋(서버 − 클라이언트) = [(t2 − t1) + (t3 − t4)] / 2
```

`t1=1000`, `t2=1014`, `t3=1016`, `t4=1012` ms이면 왕복 지연은 10 ms, 서버 시계는 9 ms 앞선 것으로 추정한다. 서버 응답 준비에 걸린 2 ms는 왕복 지연 계산에서 빠진다. 두 편도의 네트워크 지연을 같다고 가정하므로, 실제 편도 지연 차이가 4 ms라면 오프셋 추정치에 2 ms의 편향이 생긴다. [RFC 5905](https://www.rfc-editor.org/rfc/rfc5905.html#section-8)

### PTP로 유선 센서와 맞추기

PTP(Precision Time Protocol)는 네트워크 안의 기준 시계인 그랜드마스터(grandmaster)에 장치 시계를 맞춘다. 예를 들어 이더넷 LiDAR를 제어기 시계에 맞춘 뒤 드라이버가 그 시각을 ROS 메시지에 실을 수 있다. 양쪽의 PTP 도메인, 프로파일, 전송 방식과 지연 측정 방식이 호환되어야 한다. [IEEE 1588-2019](https://standards.ieee.org/ieee/1588/6825/) · [LinuxPTP ptp4l](https://www.linuxptp.org/documentation/ptp4l/)

<figure class="post-figure post-figure--diagram">

![PTP 2단계 E2E 방식에서 기준 시계와 센서가 Sync, Follow_Up, Delay_Req, Delay_Resp를 교환하는 순서](./ptp-e2e-exchange.png)

<figcaption>PTP 2단계 E2E 교환. Follow_Up은 기준 시계의 Sync 송신 시각 t₁을, Delay_Resp는 Delay_Req 수신 시각 t₄를 전달한다.</figcaption>
</figure>

그림에서 센서가 기록하는 시각은 `t2`(Sync 수신)와 `t3`(Delay_Req 송신)다. 대칭 경로를 가정하고 중간 장비의 보정 항을 생략하면 `(t2 − t1) + (t4 − t3)`의 절반이 평균 편도 지연이고, 두 항의 차이를 반으로 나누면 센서 시계의 오프셋을 얻는다. 실제 구성에서 스위치가 PTP를 지원하면 장비에서 생기는 지연을 보정하거나, 다음 구간에 기준 시각을 다시 전달할 수 있다. [IEEE 1588-2019](https://standards.ieee.org/ieee/1588/6825/) · [IETF PTP 엔터프라이즈 프로파일](https://www.rfc-editor.org/rfc/rfc9760.html)

그림의 각 시각을 컴퓨터 어디에서 기록하느냐도 중요하다. 패킷이 커널을 지난 뒤 네트워크 카드에서 실제로 나가기까지 기다린 시간은 매번 다를 수 있다.

- **소프트웨어 타임스탬프**는 커널의 네트워크 처리 경로에서 찍는다. NIC까지 남은 처리 시간과 큐 지연이 오차에 들어올 수 있다. [Linux 네트워크 타임스탬프](https://docs.kernel.org/networking/timestamping.html)
- **하드웨어 타임스탬프**는 지원 NIC가 송수신 지점 가까이에서 찍는다. Linux는 NIC에 있는 PTP Hardware Clock(PHC)을 `/dev/ptpN`으로 노출할 수 있다. `ethtool -T`로 NIC와 드라이버의 지원을 확인한다. [Linux PHC](https://docs.kernel.org/driver-api/ptp.html)
- **PHC와 시스템 시계**는 별개의 시계다. 하드웨어 타임스탬프를 쓰는 구성에서 `ptp4l`은 네트워크 동기화를, `phc2sys`는 두 로컬 시계 사이의 보정을 맡을 수 있다. 보정 방향과 PTP 시간척도·UTC 간 오프셋을 함께 확인한다. [LinuxPTP phc2sys](https://www.linuxptp.org/documentation/phc2sys/)

인터넷이 없는 현장에서는 로봇 안의 한 장비를 기준으로 두고 유선 라이다를 동기화할 수 있다. 시리얼 IMU가 부팅 후 경과시간만 준다면 같은 기준으로 옮길 변환식이 따로 필요하다. 센서가 재부팅돼 경과시간이 0으로 돌아가면 이 관계도 다시 구한다. [ROS 2의 시간과 시계](https://design.ros2.org/articles/clock_and_time.html)

## 다시 기둥 앞에서

```bash
timedatectl status                    # 시스템 시각, RTC, NTP 상태
timedatectl timesync-status           # systemd-timesyncd가 선택한 서버와 오프셋
ethtool -T eth0                        # 실제 센서 연결 NIC로 변경
sudo pmc -u -b 0 'GET PORT_DATA_SET'   # 로컬 ptp4l 포트 상태
ros2 topic echo /lidar_points --once --field header
```

`timesync-status`는 systemd-timesyncd를 쓰는 장비에서 확인한다. `pmc`가 보여 주는 것은 [로컬 ptp4l 포트 상태](https://www.linuxptp.org/documentation/pmc/)다. 라이다가 실제로 그 기준 시계를 따라가는지는 장치 쪽에서도 확인한다.

마지막으로 같은 기둥을 정지 상태와 좌·우 회전 중에 각각 기록한다. 좌회전에서 오른쪽으로 밀리던 점이 우회전에서 왼쪽으로 밀리고, 회전 속도를 두 배로 올렸을 때 어긋남도 비슷하게 커진다면 시간차를 우선 의심할 수 있다. 이때는 [공통 펄스 기록](https://docs.kernel.org/driver-api/ptp.html)으로 시계 차이를 구한 뒤, 남은 측정 간격만큼 자세를 보정해 본다. 처음에 계산한 20 cm가 얼마나 줄었는지 같은 장면에서 확인하면 된다.
