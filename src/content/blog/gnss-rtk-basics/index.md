---
title: "GPS·GNSS·RTK"
slug: "gnss-rtk-basics"
date: "2026-11-30"
createdAt: "2026-11-30T14:36:57+09:00"
category: "Perception"
tags:
  - GPS
  - GNSS
  - RTK
  - Localization
summary: "위성 신호로 위치를 구하는 원리, RTK의 반송파 위상과 기준국 차분, 로봇에서 Fixed를 확인하는 방법."
---

- **GNSS** — 위성 신호로 위치와 시각을 구하는 시스템. GPS·Galileo·GLONASS·BeiDou가 해당한다.
- **GPS** — 미국이 운영하는 GNSS.
- **RTK** — 기준국 데이터와 반송파 위상을 사용한 실시간 정밀 측위. 관측 조건이 좋으면 센티미터급 위치 추정이 가능하다. [GPS.gov GNSS 개요](https://www.gps.gov/other-global-navigation-satellite-systems-gnss) · [ESA RTK 원리](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

## GNSS 측위

1. **위성 위치 계산** — 방송 궤도 정보로 신호 송신 시각의 위성 좌표를 계산한다.
2. **의사거리 측정** — 수신 코드와 내부 코드를 맞춰 전파 지연을 추정하고 빛의 속도를 곱한다. 시계 오차와 대기 지연이 포함된다.
3. **위치·시계 오차 추정** — 단일 위성 시스템의 기본 해는 위치 `x, y, z`와 수신기 시계 오차를 구한다. 일반적으로 위성 네 개 이상의 관측이 필요하다.
   - 수신기 시계가 10 ns 어긋나면 모든 의사거리에 약 3 m의 편향이 생긴다. [FAA GPS 측위 원리](https://www.faa.gov/about/office_org/headquarters_offices/ato/service_units/techops/navservices/gnss/gps/howitworks) · [GPS.gov 삼변측량](https://www.gps.gov/trilateration)

<figure class="post-figure post-figure--diagram">

![세 위성이 각각 만들어 내는 거리 구면과 수신기 위치의 기하학 개념도](./trilateration.png)

<figcaption>위성별 거리 구면. Trex2001 · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:GPS_Spheres.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## 측위 오차

- **위성 배치(DOP)** — 위성이 한쪽에 몰리면 거리 관측 오차가 더 큰 위치 오차로 이어진다. DOP는 배치에 따른 오차 증폭을 나타낸다.
- **시계·궤도·대기** — 위성 시계 및 궤도 오차, 전리층·대류권의 전파 지연이 의사거리에 반영된다.
- **가림·다중경로** — 건물과 수목은 직접 신호를 가린다. 반사 신호만 추적하면 실제보다 긴 경로를 거리로 계산할 수 있다. 위성 수가 같아도 배치와 신호 품질에 따라 오차가 달라진다. [GPS.gov 정확도](https://archive.gps.gov/systems/gps/performance/accuracy/)

<figure class="post-figure">

![협곡에서 GPS 수신기에 도달하는 직접 신호와 암벽 반사 신호](./multipath.png)

<figcaption>직접 경로(초록)와 반사 경로(빨강). 합성 Javiersanp, 원자료 Vaughan Weather·NASA·Realbrvhrt. <a href="https://commons.wikimedia.org/wiki/File:Gps-multipath-efect.png">원본과 크레딧</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## 반송파 위상

- **관측값** — 코드 지연으로 의사거리를 구한다. 반송파 위상은 거리의 파장 내 소수 부분을 정밀하게 관측한다.
- **정수 모호성** — 위상은 한 파장마다 반복된다. 수신기가 처음 신호를 잡을 때 정수 주기 수는 미지수다.
- **GPS L1** — 파장 약 19 cm. 위상 차가 ¼주기일 때 오차 항을 생략한 거리 후보는 `N × 19 cm + 4.8 cm`다. 여러 위성의 코드와 위상 관측으로 정수 후보를 좁힌다. [ESA GNSS 관측값](https://gssc.esa.int/navipedia/index.php/GNSS_Basic_Observables)

<figure class="post-figure">

![GPS L1 반송파, C/A 의사난수 코드, 항법 데이터, 합성 신호를 쌓아 보여 주는 그림](./gps-signals.png)

<figcaption>GPS L1의 반송파·코드·항법 데이터. José Caro Ramón. <a href="https://commons.wikimedia.org/wiki/File:GPS_Signals.png">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## 기준국 차분

1. **공통 관측** — 좌표가 알려진 기준국과 이동국(rover)이 같은 시각에 같은 위성의 코드와 위상을 측정한다.
2. **관측 차분** — 같은 위성에서 기준국과 이동국의 관측을 뺀다. 예를 들어 두 관측에 +2 m 오차가 공통으로 들어가면 차분에서 상쇄된다. 이동국 주변에서만 생긴 반사는 남는다.
3. **기선·모호성 추정** — 여러 위성의 차분 관측으로 기준국에서 이동국까지의 벡터와 정수 모호성을 함께 추정한다. 추정한 기선 벡터를 기준국 좌표에 더해 이동국 좌표를 얻는다. [ESA RTK 계산 과정](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

<details>
<summary>이중 차분</summary>

1. **수신기 간 차분** — 같은 위성의 관측을 두 수신기 사이에서 빼면 위성 시계 오차가 상쇄된다.
2. **위성 간 차분** — 다른 위성의 수신기 간 차분을 다시 빼면 수신기 시계 오차도 상쇄된다.

- **잔여 오차** — 수신기별 반사와 잡음이 남는다. 기선이 길어지면 대기 지연의 차이가 커질 수 있다. [ESA 이중 차분](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

</details>

<figure class="post-figure">

![저수지 옆 삼각대에 설치된 RTK GPS 기준국을 조정하는 USGS 직원](./rtk-base.jpg)

<figcaption>고정형 RTK 기준국. Keelin Schaffrath / USGS · 퍼블릭 도메인. <a href="https://www.usgs.gov/media/images/real-time-kinematic-gps-base-station">원본</a></figcaption>
</figure>

## RTCM·NTRIP

- **RTCM** — 기준국 좌표와 위성 관측을 담는 메시지 표준.
- **NTRIP** — GNSS 데이터를 IP 네트워크로 전송하는 프로토콜. 중계 서버가 caster, 선택하는 스트림이 mountpoint다.
- **VRS** — 상시관측소(CORS) 자료로 이동국 근처의 가상 기준국 관측을 계산한다. 서비스에 따라 이동국의 대략적인 위치를 NMEA GGA로 받는다. [BKG NTRIP](https://igs.bkg.bund.de/ntrip/about) · [국토지리정보원 GNSS 서비스포털](https://geodesy.ngii.go.kr/portal/dashboard)

| 경로 | 데이터 |
| --- | --- |
| 위성 → 기준국·이동국 | 각 안테나가 수신하는 위성 신호 |
| 기준국망 → caster → NTRIP 클라이언트 → 수신기 | RTCM 기준국 좌표·관측 |
| 이동국 → 보정 서비스 | VRS 등에 필요한 NMEA GGA |
| 수신기 → ROS 드라이버 | 측위 결과와 품질 정보 |

## RTK Float·Fixed

| 상태 | 수신기 해 |
| --- | --- |
| Standalone | 자체 위성 관측으로 위치 추정 |
| RTK Float | 기준국 관측을 사용하고 정수 모호성을 실수로 추정 |
| RTK Fixed | 검증된 정수 모호성 조합을 적용 |

- **사이클 슬립(cycle slip)** — 위상 추적의 불연속으로 주기 수가 바뀌는 현상. 해당 신호의 모호성을 다시 풀어야 하며 유효 관측이 줄면 Float로 전환될 수 있다. [ESA RTK 조건](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)
- **Float 지속** — mountpoint, 수신기의 RTCM 입력, 보정 데이터 경과 시간, 공통 관측 위성을 확인한다. 특정 구간에서만 전환되면 건물·수목 가림과 반사를 점검한다.
- **Fixed 편향** — 점이 좁게 모여도 편향이 남을 수 있다. 평균 위치가 기준점보다 동쪽으로 30 cm 밀리면 동쪽 성분의 편향은 30 cm다. 기준국 좌표·좌표계·안테나 장착 위치를 확인한다. [NOAA RTK 현장 가이드](https://www.ngs.noaa.gov/PUBS_LIB/NGSRealTimeUserGuidelines.v2.0.pdf)

## 로봇 적용

- **좌표계** — 위경도는 도 단위, ENU는 기준점의 동·북·상 방향 거리다. `NavSatFix.altitude`의 WGS 84 타원체고를 정표고와 비교할 때 높이 기준을 변환한다. [ESA ENU 좌표 변환](https://gssc.esa.int/navipedia/index.php/Transformations_between_ECEF_and_ENU_coordinates) · [ROS NavSatFix](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatFix.msg)
- **안테나·방위** — GNSS 관측점과 차체 중심 사이의 장착 오프셋을 반영한다. 단일 안테나의 COG는 이동 방향이다. 정지 상태의 차체 방위는 절대 방위가 있는 IMU나 이중 안테나 기선으로 구한다.
- **품질 기록** — `NavSatFix`의 좌표·공분산과 수신기 진단을 기록한다. `NavSatStatus`에는 Float·Fixed 전용 필드가 없다. NovAtel GGA 품질값은 Fixed `4`, Float `5`다. [ROS NavSatStatus](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatStatus.msg) · [NovAtel GGA](https://docs.novatel.com/OEM7/Content/Logs/GPGGA.htm)
- **현장 검증** — 정지 상태의 ENU 위치 산포, 개활지·차폐 구간의 Fixed 유지율과 재획득 시간을 비교한다. 독립 기준점에서 절대 오차를 측정한다.

[다음 글 · Nav2 GPS 주행](/blog/nav2-gps-waypoints/)

<details>
<summary>현장 사진·측위 기법</summary>

<figure class="post-figure">

![주차장 모서리와 도로 배수구 모서리에서 좌표를 기록하는 GNSS 이동국 안테나](./rtk-field-rover.png)

<figcaption>GNSS 로버로 지점 좌표 측정. USGS · 퍼블릭 도메인. <a href="https://pubs.usgs.gov/publication/dr1230/full#dr1230-fig06">원본</a></figcaption>
</figure>

<figure class="post-figure">

![수목 주변에서 RTK 로버 장비로 현장 측량을 수행하는 사람들](./rtk-forest-rover.jpg)

<figcaption>수목 주변 RTK 측량. North Surveying. <a href="https://commons.wikimedia.org/wiki/File:SmaRTK_GNSS_RTK_Receiver_being_used_to_survey_the_forest_population_in_Switzerland..jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![국내 CORS CCSB 지점의 금속 지지대와 보호 펜스로 둘러싸인 시설](./korea-cors.jpg)

<figcaption>국내 CCSB 상시관측소. Twotwo2019 · 방향 보정 및 축소. <a href="https://commons.wikimedia.org/wiki/File:CORS_field_CCSB-03.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

<figure class="post-figure">

![프랑스와 인근 지역에 분포한 Centipède GNSS RTK 네트워크 기준국 지도](./centipede-network.png)

<figcaption>Centipède 기준국망(2021). INRAe. <a href="https://commons.wikimedia.org/wiki/File:R%C3%A9seau_GNSS_RTK_Centip%C3%A8de.png">원본과 지도 출처</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

- **DGNSS** — 좁은 의미에서 코드 기반 차분 측위.
- **PPK** — 기준국·이동국 관측의 후처리.
- **PPP** — 정밀 위성 궤도·시계 정보를 활용한 단일 수신기 측위. [ESA의 GNSS 보강 방식](https://gssc.esa.int/navipedia/index.php/GNSS_Augmentation) · [ESA의 PPP 설명](https://gssc.esa.int/navipedia/index.php/Precise_Point_Positioning)

</details>

<details>
<summary>GPS 위성·궤도</summary>

<figure class="post-figure">

![해 질 무렵 미 공군 C-17 수송기와 GPS III 위성의 운송 컨테이너](./gps-iii-transport.jpg)

<figcaption>GPS III SV10 운송 준비. Amanda Flower / U.S. Space Force · 퍼블릭 도메인. <a href="https://www.dvidshub.net/image/9470840/gps-iii-buckley-space-force-base">원본</a></figcaption>
</figure>

<figure class="post-figure">

![GPS, GLONASS, Galileo와 BeiDou 위성 궤도 높이를 다른 지구 궤도와 비교한 그림](./orbit-comparison.png)

<figcaption>위성 궤도 비교. cmglee · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:Comparison_satellite_navigation_orbits.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![지구 자전에 따라 위도 45도 관측점에서 보이는 GPS 위성 수가 변하는 애니메이션](./gps-constellation.gif)

<figcaption>초기 GPS 위성 배치. El pak · 퍼블릭 도메인. <a href="https://commons.wikimedia.org/wiki/File:ConstellationGPS.gif">원본</a></figcaption>
</figure>

</details>
