---
title: "GPS·GNSS·RTK"
slug: "gnss-rtk-basics"
date: "2026-11-30"
category: "Perception"
tags:
  - GPS
  - GNSS
  - RTK
  - Localization
summary: "위성 측위 원리, RTK 보정, 야외 로봇의 위치 품질 확인."
---

- **GNSS**는 위성항법 시스템의 총칭. GPS·Galileo·GLONASS·BeiDou가 대표적이다.
- **GPS**는 미국의 GNSS. 위성 신호로 위치와 시각을 구한다.
- **RTK**는 기준국 관측과 반송파 위상으로 위치를 보정하는 기법. 하늘이 트이고 보정이 안정적이면 센티미터급 위치를 얻을 수 있다. [GPS.gov](https://www.gps.gov/other-global-navigation-satellite-systems-gnss) · [ESA RTK](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

<figure class="post-figure">

![해 질 무렵 미 공군 C-17 수송기와 GPS III 위성의 운송 컨테이너](./gps-iii-transport.jpg)

<figcaption>GPS III SV10 운송 준비. Amanda Flower / U.S. Space Force · 퍼블릭 도메인. <a href="https://www.dvidshub.net/image/9470840/gps-iii-buckley-space-force-base">원본</a></figcaption>
</figure>

<details class="post-toc" id="목차">
<summary>목차</summary>

1. [측위 원리](#측위-원리)
2. [측위 오차](#측위-오차)
3. [RTK](#rtk)
4. [보정 통신](#보정-통신)
5. [좌표와 현장 점검](#좌표와-현장-점검)

</details>

## 측위 원리

1. **위성 송신** — 송신 시각, 위성 식별 코드, 궤도 정보를 방송한다.
2. **의사거리 계산** — 코드가 도착한 지연에 빛의 속도를 곱한다. 시계 오차와 대기 지연이 포함된다.
3. **3D 위치 계산** — 한 위성 시스템에서 위치 `x, y, z`와 수신기 시계 오차를 풀려면 일반적으로 위성 네 개 이상이 필요하다. [FAA GPS 동작 원리](https://www.faa.gov/about/office_org/headquarters_offices/ato/service_units/techops/navservices/gnss/gps/howitworks) · [GPS.gov 삼변측량](https://www.gps.gov/trilateration)

- **숫자로 보기** — 빛은 10 ns 동안 약 3 m 이동한다. 수신기 시계가 10 ns 앞서면 같은 수신기의 거리 관측에 약 3 m의 공통 편향이 생긴다. 수신기는 위성별 관측을 함께 풀어 위치와 시계 편향을 동시에 추정한다.
- **그림 읽기** — 각 위성을 중심으로 측정 거리만큼 떨어진 지점은 구면을 이룬다. 여러 구면의 교차가 위치 후보를 좁히고, 실제 수신기는 시계 편향과 관측 잡음까지 고려해 가장 잘 맞는 위치를 구한다.

<figure class="post-figure post-figure--diagram">

![세 위성이 각각 만들어 내는 거리 구면과 수신기 위치의 기하학 개념도](./trilateration.png)

<figcaption>위성별 거리 구면. Trex2001 · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:GPS_Spheres.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

<details>
<summary>위성 궤도와 배치</summary>

<figure class="post-figure">

![GPS, GLONASS, Galileo와 BeiDou 위성 궤도 높이를 다른 지구 궤도와 비교한 그림](./orbit-comparison.png)

<figcaption>위성 궤도 비교. cmglee · PNG 변환. <a href="https://commons.wikimedia.org/wiki/File:Comparison_satellite_navigation_orbits.svg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

<figure class="post-figure post-figure--diagram">

![지구 자전에 따라 위도 45도 관측점에서 보이는 GPS 위성 수가 변하는 애니메이션](./gps-constellation.gif)

<figcaption>초기 GPS 위성 배치. El pak · 퍼블릭 도메인. <a href="https://commons.wikimedia.org/wiki/File:ConstellationGPS.gif">원본</a></figcaption>
</figure>

</details>

## 측위 오차

- **위성 배치(DOP)** — 위성이 한쪽에 몰리면 거리 오차가 더 큰 위치 오차로 이어진다.
- **대기 지연** — 전리층·대류권을 지나며 도착 시각이 달라진다. 다중 주파수는 전리층 지연 추정에 도움이 된다.
- **가림과 다중경로** — 건물·수목이 신호를 막거나, 벽·지면에서 반사된 신호가 거리를 왜곡한다. 로버 주변 반사는 RTK에서도 남을 수 있다. [GPS.gov 정확도](https://www.gps.gov/gps-accuracy) · [NOAA RTK 가이드](https://www.ngs.noaa.gov/PUBS_LIB/NGSRealTimeUserGuidelines.v2.0.pdf)

- **건물 옆에서 위치가 밀리는 이유** — 직접 신호가 벽에 가리고 반사 신호만 들어오면 수신기는 실제보다 긴 경로를 측정할 수 있다. 건물 양쪽에서 보고되는 위성 수가 같아도 관측 방향과 신호 품질에 따라 오차가 달라진다.

<figure class="post-figure">

![협곡에서 GPS 수신기에 도달하는 직접 신호와 암벽 반사 신호](./multipath.png)

<figcaption>직접 경로(초록)와 반사 경로(빨강). 합성 Javiersanp, 원자료 Vaughan Weather·NASA·Realbrvhrt. <a href="https://commons.wikimedia.org/wiki/File:Gps-multipath-efect.png">원본과 크레딧</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

## RTK

1. **공통 관측** — 좌표를 아는 기준국(base)과 로버(rover)가 같은 위성을 관측한다.
2. **차분** — 두 수신기와 두 위성 사이의 관측 차이로 시계 오차를 제거하고, 가까운 수신기에 공통인 대기 오차를 줄인다.
3. **정수 모호성 추정** — GPS L1 반송파 한 주기는 약 19 cm. 수신기는 위상의 소수 주기를 읽고, 신호 경로에 들어 있는 완전한 주기 수를 추정한다. [ESA RTK 원리](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

<details>
<summary>위상의 정수 모호성과 이중 차분</summary>

- **위상은 반복된다** — 신호 경로 길이가 한 파장만큼 달라지면 반송파 위상은 같은 값으로 되돌아온다. GPS L1의 ¼주기는 약 4.8 cm이며, 위상만 보면 `N × 19 cm + 4.8 cm`에서 `N`이 얼마인지 모른다. 실제 수신기는 여러 위성의 코드와 위상 관측을 함께 써서 정수 후보를 좁힌다.
- **같은 위성, 다른 수신기** — 기준국과 로버가 같은 위성에서 측정한 값의 차이를 취하면 그 위성의 시계 오차가 소거된다.
- **다른 위성으로 한 번 더 차분** — 두 위성에 대해 위 차이를 한 번 더 빼면 두 수신기의 시계 오차도 소거된다. 기선이 길어질수록 양쪽 대기 지연이 달라져 남는 오차가 커질 수 있다. [ESA RTK 원리](https://gssc.esa.int/navipedia/index.php/RTK_Fundamentals)

</details>

| 상태 | 의미 |
| --- | --- |
| Standalone | 수신기 자체 관측으로 위치 계산 |
| RTK Float | 모호성을 실수로 추정 |
| RTK Fixed | 검증한 정수 모호성 해를 채택 |

- **Fixed 품질** — 기준국 좌표가 틀리면 로버 위치도 밀린다. 반사·신호 단절·오래된 보정은 정수 해를 잃는 원인이 된다.
- **Float 복귀** — 위상 추적이 끊겨 누적 주기 수가 바뀌는 현상을 `cycle slip`이라 한다. 해당 관측의 정수 모호성을 다시 풀어야 하며, 유효한 관측이 부족하면 수신기가 Float로 내려갈 수 있다. Fixed 상태라도 기준점과 비교해 절대 오차를 확인한다. [NOAA RTK 가이드](https://www.ngs.noaa.gov/PUBS_LIB/NGSRealTimeUserGuidelines.v2.0.pdf)
- **상태 확인** — ZED-F9P의 GGA 품질값은 Fixed `4`, Float `5`. ROS `NavSatFix`와 함께 수신기 진단을 기록한다. [u-blox ZED-F9P 매뉴얼](https://content.u-blox.com/sites/default/files/ZED-F9P_IntegrationManual_UBX-18010802.pdf) · [ROS NavSatStatus](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatStatus.msg)

<figure class="post-figure">

![저수지 옆 삼각대에 설치된 RTK GPS 기준국을 조정하는 USGS 직원](./rtk-base.jpg)

<figcaption>RTK 기준국 설치. Keelin Schaffrath / USGS · 퍼블릭 도메인. <a href="https://www.usgs.gov/media/images/real-time-kinematic-gps-base-station">원본</a></figcaption>
</figure>

<details>
<summary>반송파와 로버 사진</summary>

<figure class="post-figure">

![GPS L1 반송파, C/A 의사난수 코드, 항법 데이터, 합성 신호를 쌓아 보여 주는 그림](./gps-signals.png)

<figcaption>GPS L1의 반송파·코드·항법 데이터. José Caro Ramón. <a href="https://commons.wikimedia.org/wiki/File:GPS_Signals.png">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

<figure class="post-figure">

![주차장 모서리와 도로 배수구 모서리에서 좌표를 기록하는 GNSS 이동국 안테나](./rtk-field-rover.png)

<figcaption>GNSS 로버로 지점 좌표 측정. USGS · 퍼블릭 도메인. <a href="https://pubs.usgs.gov/publication/dr1230/full#dr1230-fig06">원본</a></figcaption>
</figure>

</details>

## 보정 통신

- **RTCM** — 기준국 좌표와 관측을 담는 메시지 형식.
- **NTRIP** — 인터넷으로 GNSS 데이터를 전달하는 프로토콜. 클라이언트가 caster의 mountpoint를 선택해 RTCM을 받고 수신기에 전달한다.
- **CORS·VRS** — CORS는 상시관측소, VRS는 여러 기준국 관측으로 로버 근처에 가상 기준점을 만드는 네트워크 RTK 방식. 서비스에 따라 현재 위치를 NMEA GGA로 전송한다. [BKG NTRIP](https://igs.bkg.bund.de/ntrip/about) · [국토지리정보원 GNSS 서비스포털](https://geodesy.ngii.go.kr/portal/dashboard)
- **다른 방식** — DGNSS는 코드 차분, PPK는 기록한 기준국·로버 관측의 후처리, PPP는 정밀 위성 궤도·시계 정보를 사용하는 측위. [ESA GNSS 보강 기법](https://gssc.esa.int/navipedia/index.php/GNSS_Augmentation) · [ESA PPP](https://gssc.esa.int/navipedia/index.php/Precise_Point_Positioning) · [USGS GPS 개요](https://water.usgs.gov/usgs/osw/gps/index.html)

- **로봇에서의 실제 흐름** — `기준국 → caster → NTRIP 클라이언트 → GNSS 수신기`. 수신기가 RTCM을 자기 위성 관측과 결합해 위치를 계산하고, ROS 드라이버는 결과를 `NavSatFix`로 내보낸다. VRS에서 GGA는 로봇에서 서비스로, RTCM은 서비스에서 로봇으로 흐른다.
- **인터넷 연결과 보정 품질 확인** — caster에 연결됐어도 수신기가 지원하는 메시지가 도착해야 한다. Float가 계속되면 수신기에 보정이 들어오는지, 보정 나이가 증가하는지, 기준국과 공통으로 관측하는 신호가 충분한지 확인한다. [u-blox ZED-F9P 매뉴얼](https://content.u-blox.com/sites/default/files/ZED-F9P_IntegrationManual_UBX-18010802.pdf)

<details>
<summary>상시관측소와 기준국망</summary>

<figure class="post-figure post-figure--diagram">

![국내 CORS CCSB 지점의 금속 지지대와 보호 펜스로 둘러싸인 시설](./korea-cors.jpg)

<figcaption>국내 CCSB 상시관측소. Twotwo2019 · 방향 보정 및 축소. <a href="https://commons.wikimedia.org/wiki/File:CORS_field_CCSB-03.jpg">원본</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</figcaption>
</figure>

<figure class="post-figure">

![프랑스와 인근 지역에 분포한 Centipède GNSS RTK 네트워크 기준국 지도](./centipede-network.png)

<figcaption>Centipède 기준국망(2021). INRAe. <a href="https://commons.wikimedia.org/wiki/File:R%C3%A9seau_GNSS_RTK_Centip%C3%A8de.png">원본과 지도 출처</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</figcaption>
</figure>

</details>

## 좌표와 현장 점검

- **좌표** — WGS 84 위경도는 도 단위. ECEF는 지구 중심의 직교 좌표, ENU는 기준점의 동·북·상 좌표, UTM은 구역별 미터 좌표다.
- **높이** — ROS `NavSatFix.altitude`는 WGS 84 타원체고. 정표고에 지오이드고를 더하면 타원체고를 얻는다. [ESA 좌표 변환](https://gssc.esa.int/navipedia/index.php/Transformations_between_ECEF_and_ENU_coordinates) · [ROS NavSatFix](https://github.com/ros2/common_interfaces/blob/jazzy/sensor_msgs/msg/NavSatFix.msg)
- **안테나** — 하늘이 열린 위치에 고정하고 차체 중심과의 거리를 실측한다. 오프셋을 반영하지 않으면 제자리 회전 중 위치가 원을 그릴 수 있다.
- **방위** — 단일 안테나의 COG는 이동 방향이다. 정지 중 차체 yaw가 필요하면 지구 기준 IMU 방위나 이중 안테나 기선을 사용한다.
- **검증** — 개활지·건물 옆·수목 아래에서 위치 산포, 위성 수, 보정 나이, Fixed 유지율과 재획득 시간을 기록한다. 독립 기준점을 사용하면 절대 오차도 구할 수 있다.
- **산포와 절대 오차** — 정지 로그를 ENU로 바꾼 뒤 중앙 위치에서 얼마나 퍼졌는지 본다. 점들이 좁게 모여도 그 중심이 기준점에서 30 cm 떨어져 있다면 30 cm의 편향이 남은 것이다. 같은 지점에서 여러 번 초기화해 반복성도 확인한다.

<details>
<summary>수목 주변 측량 사진</summary>

<figure class="post-figure">

![수목 주변에서 RTK 로버 장비로 현장 측량을 수행하는 사람들](./rtk-forest-rover.jpg)

<figcaption>수목 주변 RTK 측량. North Surveying. <a href="https://commons.wikimedia.org/wiki/File:SmaRTK_GNSS_RTK_Receiver_being_used_to_survey_the_forest_population_in_Switzerland..jpg">원본</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</figcaption>
</figure>

</details>

[다음 글 · Nav2 GPS 주행](/blog/nav2-gps-waypoints/)
